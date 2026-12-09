/* ==========================================
   LILIYA MART - COMPLETE STORE APPLICATION
   Supabase + Manual UPI Payment
   ========================================== */

const SUPABASE_URL = 'https://gndcxryibnhjhqtjwbim.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_pTEBJxCwnhgB3aphAOplDg_rBkyVDpo';

// IMPORTANT: Enter your real UPI ID before accepting payments.
const UPI_ID = 'igpr1ncethakor@okhdfcbank';
const STORE_NAME = 'Liliya Mart';

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = id => document.getElementById(id);

const money = n => '₹' + Number(n || 0).toLocaleString('en-IN');

const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;',
  '"':'&quot;', "'":'&#39;'
}[c]));

let language = 'en';
let categories = [];
let products = [];
let selectedCategory = 'all';
let cart = [];
let user = null;
let profile = null;
let authMode = 'signin';
let editingType = 'product';
let pendingPayment = false;

// ==========================================
// CATEGORY THEMES
// ==========================================

function themeFor(category) {
  const name = (category?.name || '').toLowerCase();

  if (/medicine|દવા|pharma|medical/.test(name)) {
    return {
      main:'#ffffff',
      dark:'#376f82',
      soft:'#f2f8fa',
      bg:'#ffffff',
      ink:'#24343a',
      top:'#263b43'
    };
  }

  if (/vegetable|શાક/.test(name)) {
    return {
      main:'#258348',
      dark:'#155c32',
      soft:'#e5f5e9',
      bg:'#f5fbf6',
      ink:'#1c3525',
      top:'#ffffff'
    };
  }

  if (/grocery|કરિયાણું|kirana/.test(name)) {
    return {
      main:'#efb91c',
      dark:'#805d00',
      soft:'#fff3cf',
      bg:'#fffaf0',
      ink:'#342a13',
      top:'#33270a'
    };
  }

  const color = category?.theme_color;

  if (color && /^#[0-9a-f]{6}$/i.test(color)) {
    return {
      main:color,
      dark:color,
      soft:color + '20',
      bg:'#fbfcfb',
      ink:'#26332b',
      top:'#ffffff'
    };
  }

  return {
    main:'#258348',
    dark:'#155c32',
    soft:'#e5f5e9',
    bg:'#f5fbf6',
    ink:'#1c3525',
    top:'#ffffff'
  };
}

function applyTheme() {
  const category = categories.find(c => c.id === selectedCategory);
  const theme = themeFor(category);
  const root = document.documentElement.style;

  root.setProperty('--theme', theme.main);
  root.setProperty('--theme-dark', theme.dark);
  root.setProperty('--theme-soft', theme.soft);
  root.setProperty('--theme-bg', theme.bg);
  root.setProperty('--ink', theme.ink);
  root.setProperty('--top-ink', theme.top);

  document.querySelector('meta[name="theme-color"]').content =
    theme.main;
}

function emojiFor(category) {
  if (/vegetable|શાક/i.test(category || '')) return '🥦';
  if (/fruit|ફળ/i.test(category || '')) return '🍎';
  if (/medicine|દવા|pharma/i.test(category || '')) return '💊';
  if (/dairy|દૂધ/i.test(category || '')) return '🥛';
  return '🛒';
}

// ==========================================
// NOTIFICATIONS
// ==========================================

function showNotice(title, message) {
  $('noticeTitle').textContent = title;
  $('noticeText').textContent = message;
  $('noticeDialog').showModal();
}

function closeDialog(id) {
  $(id).close();
}

function label(en, gu) {
  return language === 'gu' ? gu || en : en;
}

// ==========================================
// AUTHENTICATION
// ==========================================

function openAuth() {
  authMode = 'signin';

  $('authTitle').textContent = 'Sign in';
  $('authSubmit').textContent = 'Sign in';
  $('signupFields').classList.add('hidden');
  $('authSwitch').textContent = 'Create a new account';
  $('authMessage').textContent = '';

  $('authDialog').showModal();
}

async function loadProfile() {
  if (!user) {
    profile = null;
    return;
  }

  const { data, error } = await db
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) console.error(error);

  profile = data || null;
}

function renderAccountButton() {
  $('accountButton').textContent = user
    ? profile?.full_name || user.email.split('@')[0]
    : 'Sign in';

  $('adminNav').classList.toggle('hidden', !profile?.is_admin);
}

async function refreshSession() {
  const { data } = await db.auth.getSession();

  user = data.session?.user || null;

  await loadProfile();
  renderAccountButton();
}

async function authSubmit(e) {
  e.preventDefault();

  const email = $('authEmail').value.trim();
  const password = $('authPassword').value;

  $('authMessage').textContent = 'Please wait...';

  let result;

  if (authMode === 'signup') {
    result = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: $('authName').value.trim(),
          phone: $('authPhone').value.trim()
        }
      }
    });
  } else {
    result = await db.auth.signInWithPassword({
      email,
      password
    });
  }

  if (result.error) {
    $('authMessage').textContent = result.error.message;
    return;
  }

  if (authMode === 'signup' && !result.data.session) {
    $('authMessage').textContent =
      'Account created. Confirm your email, then sign in.';
    return;
  }

  await refreshSession();

  $('authDialog').close();

  showNotice('Welcome', 'You are signed in successfully.');
}

async function handleAccount() {
  if (!user) {
    openAuth();
    return;
  }

  const choice = confirm(
    'Press OK to view your orders. Press Cancel to sign out.'
  );

  if (choice) {
    await loadMyOrders();
    $('ordersPanel').classList.remove('hidden');
    $('ordersPanel').scrollIntoView({ behavior:'smooth' });
  } else {
    await db.auth.signOut();
    await refreshSession();
    showNotice('Signed out', 'You have been signed out.');
  }
}

// ==========================================
// LOAD STORE
// ==========================================

async function loadStore() {
  $('loadStatus').textContent = 'Loading store...';

  const [catRes, prodRes] = await Promise.all([
    db.from('categories')
      .select('*')
      .eq('is_active', true)
      .order('created_at'),

    db.from('products')
      .select('*')
      .eq('active', true)
      .eq('is_available', true)
      .order('created_at', { ascending:false })
  ]);

  categories = catRes.data || [];
  products = prodRes.data || [];

  if (!categories.length) {
    categories = [{
      id:'all',
      name:'All',
      name_gu:'બધી',
      icon:'🛍️'
    }];
  }

  $('loadStatus').textContent =
    catRes.error || prodRes.error
      ? 'Store connection issue'
      : 'Live products';

  if (catRes.error) console.error(catRes.error);
  if (prodRes.error) console.error(prodRes.error);

  if (
    selectedCategory !== 'all' &&
    !categories.some(c => c.id === selectedCategory)
  ) {
    selectedCategory = 'all';
  }

  renderCategories();
  renderProducts();
  applyTheme();
}

// ==========================================
// CATEGORIES
// ==========================================

function renderCategories() {
  const all = {
    id:'all',
    name:'All',
    name_gu:'બધી',
    icon:'🛍️'
  };

  const list = [all, ...categories.filter(c => c.id !== 'all')];

  $('categoryGrid').innerHTML = list.map(c => `
    <button class="category-card ${
      selectedCategory === c.id ? 'selected' : ''
    }" data-cat="${safe(c.id)}">
      <span class="emoji">${safe(c.icon || emojiFor(c.name))}</span>
      <span>${safe(language === 'gu'
        ? c.name_gu || c.name
        : c.name)}</span>
    </button>
  `).join('');

  document.querySelectorAll('[data-cat]').forEach(button => {
    button.onclick = () => {
      selectedCategory = button.dataset.cat;

      applyTheme();
      renderCategories();
      renderProducts();
    };
  });
}

// ==========================================
// PRODUCTS
// ==========================================

function productMatches(product, query) {
  return !query || [
    product.name,
    product.name_gu,
    product.category,
    product.description
  ].some(value =>
    String(value || '').toLowerCase().includes(query)
  );
}

function renderProducts() {
  const query = $('searchInput').value.trim().toLowerCase();

  const category = categories.find(
    c => c.id === selectedCategory
  );

  const list = products.filter(p =>
    (
      selectedCategory === 'all' ||
      p.category_id === selectedCategory ||
      p.category === category?.name
    ) && productMatches(p, query)
  );

  $('productCount').textContent = `${list.length} items`;

  $('productGrid').innerHTML = list.map(p => {
    const stock = Number(p.stock_quantity ?? p.stock ?? 0);

    const image = p.image_url
      ? `<img src="${safe(p.image_url)}"
          alt="${safe(p.name)}"
          loading="lazy"
          onerror="this.remove()">`
      : emojiFor(p.category);

    return `
      <article class="product-card">
        <div class="product-visual">${image}</div>

        <h3>${safe(language === 'gu'
          ? p.name_gu || p.name
          : p.name)}</h3>

        <div class="product-unit">
          ${safe(p.unit || '1 piece')}
        </div>

        <div class="product-bottom">
          <span class="product-price">${money(p.price)}</span>

          <button class="add-button"
            data-add="${safe(p.id)}"
            ${stock <= 0 ? 'disabled' : ''}>
            ${stock <= 0 ? 'Out of stock' : 'Add +'}
          </button>
        </div>
      </article>
    `;
  }).join('');

  $('emptyState').classList.toggle('hidden', list.length > 0);

  document.querySelectorAll('[data-add]').forEach(button => {
    button.onclick = () => addToCart(button.dataset.add);
  });
}

// ==========================================
// SHOPPING CART
// ==========================================

function addToCart(id) {
  const product = products.find(p => p.id === id);

  if (!product) return;

  const item = cart.find(i => i.id === id);
  const stock = Number(
    product.stock_quantity ?? product.stock ?? 0
  );

  if (item && item.quantity >= stock) {
    showNotice('Stock limit', `Only ${stock} available.`);
    return;
  }

  if (!item) {
    cart.push({ id, quantity:1 });
  } else {
    item.quantity++;
  }

  renderCart();
}

function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  const product = products.find(p => p.id === id);

  if (!item || !product) return;

  const stock = Number(
    product.stock_quantity ?? product.stock ?? 0
  );

  item.quantity += delta;

  if (item.quantity > stock) item.quantity = stock;

  cart = cart.filter(i => i.quantity > 0);

  renderCart();
}

function cartTotal() {
  return cart.reduce((total, item) => {
    const product = products.find(p => p.id === item.id);

    return total + Number(product?.price || 0) * item.quantity;
  }, 0);
}

function renderCart() {
  const count = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  $('cartCount').textContent = count;
  $('cartTotal').textContent = money(cartTotal());
  $('checkoutTotal').textContent = money(cartTotal());

  if (!cart.length) {
    $('cartItems').innerHTML =
      '<p class="cart-empty">Your cart is empty.</p>';
    return;
  }

  $('cartItems').innerHTML = cart.map(item => {
    const product = products.find(p => p.id === item.id);

    return `
      <div class="cart-row">
        <span class="cart-row-name">
          <strong>${safe(product?.name)}</strong>
          <br>
          <small>${money(product?.price)} × ${item.quantity}</small>
        </span>

        <div class="quantity-controls">
          <button data-minus="${safe(item.id)}">−</button>
          <strong>${item.quantity}</strong>
          <button data-plus="${safe(item.id)}">+</button>
        </div>
      </div>
    `;
  }).join('');

  document.querySelectorAll('[data-minus]').forEach(b => {
    b.onclick = () => changeQty(b.dataset.minus, -1);
  });

  document.querySelectorAll('[data-plus]').forEach(b => {
    b.onclick = () => changeQty(b.dataset.plus, 1);
  });
}

// ==========================================
// LANGUAGE
// ==========================================

function setLanguage(next) {
  language = next;

  document.documentElement.lang = language;

  document.querySelectorAll('[data-en][data-gu]').forEach(el => {
    el.textContent = language === 'en'
      ? el.dataset.en
      : el.dataset.gu;
  });

  $('searchInput').placeholder = language === 'en'
    ? 'Search products...'
    : 'વસ્તુઓ શોધો...';

  $('languageToggle').textContent =
    language === 'en' ? 'ગુજરાતી' : 'English';

  renderCategories();
  renderProducts();
  renderCart();
}

// ==========================================
// CHECKOUT AND MANUAL UPI PAYMENT
// ==========================================

function openCheckout() {
  if (!cart.length) {
    showNotice('Empty cart', 'Add products before checkout.');
    return;
  }

  if (!user) {
    openAuth();
    showNotice(
      'Sign in required',
      'Please sign in before placing an order.'
    );
    return;
  }

  pendingPayment = false;

  $('deliveryName').value =
    profile?.full_name || user.user_metadata?.full_name || '';

  $('deliveryPhone').value =
    profile?.phone || user.user_metadata?.phone || '';

  $('payButton').textContent = 'Continue to payment';

  $('checkoutDialog').showModal();
}

function startManualPayment() {
  if (UPI_ID === 'igpr1ncethakor@okhdfcbank') {
    showNotice(
      'UPI not configured',
      'The store owner must enter the real UPI ID in app.js before accepting payments.'
    );
    return;
  }

  const amount = cartTotal();

  const params = new URLSearchParams({
    pa: UPI_ID,
    pn: STORE_NAME,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: 'Liliya Mart Order'
  });

  const upiLink = `upi://pay?${params.toString()}`;

  const link = document.createElement('a');
  link.href = upiLink;
  link.click();

  pendingPayment = true;

  $('payButton').textContent = 'I have paid - Submit order';

  showNotice(
    'Complete your payment',
    'Pay the exact amount using your UPI app. Return to Liliya Mart and tap I have paid - Submit order. Keep your UPI transaction reference ready.'
  );
}

async function submitManualOrder(e) {
  e.preventDefault();

  if (!cart.length || !user) return;

  if (!pendingPayment) {
    startManualPayment();
    return;
  }

  const reference = prompt(
    'Enter your UPI transaction ID / UTR number after payment:'
  );

  if (!reference || !reference.trim()) {
    showNotice(
      'Payment reference required',
      'Enter your UPI transaction reference to submit your order.'
    );
    return;
  }

  const button = $('payButton');

  button.disabled = true;
  button.textContent = 'Submitting order...';

  try {
    const orderItems = cart.map(item => ({
      product_id: item.id,
      quantity: item.quantity
    }));

    const address = [
      $('deliveryName').value.trim(),
      $('deliveryPhone').value.trim(),
      $('deliveryAddress').value.trim(),
      $('deliveryVillage').value.trim(),
      $('deliveryLandmark').value.trim()
    ].filter(Boolean).join(', ');

    const { data: order, error: orderError } = await db
      .from('orders')
      .insert({
        user_id: user.id,
        total_amount: cartTotal(),
        status: 'payment_pending',
        shipping_address:
          address + ' | UPI reference: ' + reference.trim()
      })
      .select()
      .single();

    if (orderError) throw orderError;

    const rows = orderItems.map(item => ({
      order_id: order.id,
      product_id: item.product_id,
      quantity: item.quantity
    }));

    const { error: itemsError } = await db
      .from('order_items')
      .insert(rows);

    if (itemsError) throw itemsError;

    cart = [];
    pendingPayment = false;

    renderCart();

    $('checkoutDialog').close();

    button.disabled = false;
    button.textContent = 'Continue to payment';

    await loadMyOrders();

    showNotice(
      'Order submitted',
      'Your order has been submitted for manual payment verification. Order ID: ' + order.id
    );

  } catch (error) {
    console.error(error);

    button.disabled = false;
    button.textContent = 'I have paid - Submit order';

    showNotice(
      'Order submission failed',
      error.message
    );
  }
}

// ==========================================
// CUSTOMER ORDERS
// ==========================================

async function loadMyOrders() {
  if (!user) return;

  const { data, error } = await db
    .from('orders')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending:false })
    .limit(30);

  if (error) {
    $('myOrders').textContent = error.message;
    return;
  }

  $('myOrders').innerHTML = (data || []).map(order => `
    <div class="order-card">
      <div>
        <strong>Order ${safe(order.id.slice(0, 8))}</strong>
        <small>${new Date(order.created_at).toLocaleString()}</small>
        <small>${money(order.total_amount)}</small>
      </div>
      <span class="status-pill">${safe(order.status)}</span>
    </div>
  `).join('') || '<p>No orders yet.</p>';
}

// ==========================================
// ADMIN DASHBOARD
// ==========================================

async function adminCheck() {
  if (!profile?.is_admin) {
    showNotice('Access denied', 'Admin access is required.');
    return;
  }

  await loadAdmin();

  $('adminPanel').classList.remove('hidden');
  $('adminPanel').scrollIntoView({ behavior:'smooth' });
}

async function loadAdmin() {
  await Promise.all([
    loadAdminProducts(),
    loadAdminCategories(),
    loadAdminOrders()
  ]);
}

async function loadAdminProducts() {
  const { data, error } = await db
    .from('products')
    .select('*')
    .order('created_at', { ascending:false });

  if (error) {
    $('adminProductList').textContent = error.message;
    return;
  }

  $('adminProductList').innerHTML = (data || []).map(p => `
    <div class="admin-row">
      <div>
        <strong>${safe(p.name)}</strong>
        <small>${money(p.price)} • Stock ${p.stock_quantity ?? p.stock ?? 0}</small>
      </div>
      <div class="admin-actions">
        <button data-edit-product="${safe(p.id)}">Edit</button>
        <button data-delete-product="${safe(p.id)}">Delete</button>
      </div>
    </div>
  `).join('') || '<p>No products.</p>';

  document.querySelectorAll('[data-edit-product]').forEach(b => {
    b.onclick = () => editProduct(b.dataset.editProduct);
  });

  document.querySelectorAll('[data-delete-product]').forEach(b => {
    b.onclick = () => deleteProduct(b.dataset.deleteProduct);
  });
}

async function loadAdminCategories() {
  const { data, error } = await db
    .from('categories')
    .select('*')
    .order('created_at');

  if (error) {
    $('adminCategoryList').textContent = error.message;
    return;
  }

  $('adminCategoryList').innerHTML = (data || []).map(c => `
    <div class="admin-row">
      <div>
        <strong>${safe(c.icon)} ${safe(c.name)}</strong>
        <small>${safe(c.name_gu || '')}</small>
      </div>
      <div class="admin-actions">
        <button data-edit-category="${safe(c.id)}">Edit</button>
        <button data-delete-category="${safe(c.id)}">Delete</button>
      </div>
    </div>
  `).join('') || '<p>No categories.</p>';

  document.querySelectorAll('[data-edit-category]').forEach(b => {
    b.onclick = () => editCategory(b.dataset.editCategory);
  });

  document.querySelectorAll('[data-delete-category]').forEach(b => {
    b.onclick = () => deleteCategory(b.dataset.deleteCategory);
  });
}

async function loadAdminOrders() {
  const { data, error } = await db
    .from('orders')
    .select('*')
    .order('created_at', { ascending:false })
    .limit(100);

  if (error) {
    $('adminOrderList').textContent = error.message;
    return;
  }

  $('adminOrderList').innerHTML = (data || []).map(o => `
    <div class="order-card">
      <div>
        <strong>Order ${safe(o.id.slice(0, 8))}</stro
