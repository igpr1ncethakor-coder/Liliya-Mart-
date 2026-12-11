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

async function readApiResponse(response) {
  const raw = await response.text();
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    const isHtml = /<!doctype html|<html/i.test(raw);
    throw new Error(isHtml
      ? 'The OTP API returned the website page instead of JSON. The server route did not run correctly. Please wait for the latest deployment; this is a server-side issue.'
      : 'The OTP server returned an unreadable response. Please try again later.');
  }
}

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
let authMode = 'customer';
let adminLoginMode = false;
let otpRequestId = null;
let customerSessionError = '';
let selectedDeliveryCoords = null;
let deliveryMap = null;
let deliveryMarker = null;
let customerDetails = JSON.parse(localStorage.getItem('liliya_customer') || 'null');
let editingType = 'product';
let pendingPayment = false;
let deliveryFee = 0;
let deliveryDistanceKm = 0;
let deliveryQuoteReady = false;
let deliveryQuoteBusy = false;
let pendingCheckoutData = null;
const LILIYA_ORIGIN = [71.36569, 21.53551]; // Liliya Mota village centre

// ==========================================
// CATEGORY THEMES
// ==========================================

function themeFor(category) {
  const name = (category?.name || '').toLowerCase();
  if (/medicine|medicines|pharmacy|pharma|medical|dava|દવા/.test(name)) return {
    main:'#e879a7', dark:'#a83265', soft:'#fde8f0', bg:'#fff5f8', ink:'#54243a', top:'#ffffff'
  };
  if (/vegetable|vegetables|sabji|shaak|શાક|ભાજી/.test(name)) return {
    main:'#258348', dark:'#155c32', soft:'#e5f5e9', bg:'#f5fbf6', ink:'#1c3525', top:'#ffffff'
  };
  if (/grocery|groceries|kirana|general store|કરિયાણું|કરિયાણા/.test(name)) return {
    main:'#d6a514', dark:'#805d00', soft:'#fff3cf', bg:'#fffaf0', ink:'#342a13', top:'#ffffff'
  };
  if (/fruit|fruits|ફળ/.test(name)) return {
    main:'#3987d7', dark:'#205b9b', soft:'#e8f2ff', bg:'#f4f8ff', ink:'#20344d', top:'#ffffff'
  };
  if (/dairy|milk|દૂધ/.test(name)) return {
    main:'#8965c7', dark:'#56378e', soft:'#f0eaff', bg:'#f8f5ff', ink:'#33264b', top:'#ffffff'
  };
  if (/household|home|ઘર/.test(name)) return {
    main:'#7b8794', dark:'#46515d', soft:'#edf0f3', bg:'#f6f7f8', ink:'#303942', top:'#ffffff'
  };
  const color = category?.theme_color;
  if (color && /^#[0-9a-f]{6}$/i.test(color)) return {
    main:color, dark:color, soft:color+'20', bg:'#fbfcfb', ink:'#26332b', top:'#ffffff'
  };
  return {main:'#258348',dark:'#155c32',soft:'#e5f5e9',bg:'#f5fbf6',ink:'#1c3525',top:'#ffffff'};
}

function applyTheme() {
  const category = categories.find(c => c.id === selectedCategory);
  const theme = selectedCategory === 'all' ? themeFor(null) : themeFor(category);
  const root = document.documentElement.style;
  root.setProperty('--theme', theme.main);
  root.setProperty('--theme-dark', theme.dark);
  root.setProperty('--theme-soft', theme.soft);
  root.setProperty('--theme-bg', theme.bg);
  root.setProperty('--ink', theme.ink);
  root.setProperty('--top-ink', theme.top);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme.main;
}

function categoryColors(category) {
  const theme = themeFor(category);
  return [theme.main, theme.soft, theme.dark];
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
  const dialog = $(id);
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) {
    dialog.close();
  }
  dialog.removeAttribute('open');
  dialog.classList.remove('open');
}

function label(en, gu) {
  return language === 'gu' ? gu || en : en;
}

// ==========================================
// AUTHENTICATION
// ==========================================

function openAuth() {
  adminLoginMode = false;
  otpRequestId = null;
  $('authTitle').textContent = 'Customer login';
  $('customerFields').classList.remove('hidden');
  $('otpFields').classList.add('hidden');
  $('adminFields').classList.add('hidden');
  $('authSubmit').textContent = 'Request OTP';
  $('authSwitch').textContent = 'Admin sign in';
  $('authName').value = customerDetails?.name || '';
  $('authPhone').value = customerDetails?.phone || '';
  $('authOtp').value = '';
  $('authMessage').textContent = '';
  $('otpRequestStatus').textContent = '';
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
  $('accountButton').textContent = profile?.is_admin
    ? (profile.full_name || 'Admin')
    : (user ? (customerDetails?.name || profile?.full_name || 'My account') : 'Sign in');

  $('adminNav').classList.toggle('hidden', !profile?.is_admin);
  const logoutButton = $('logoutCustomer');
  if (logoutButton) logoutButton.classList.toggle('hidden', !user || Boolean(profile?.is_admin));
}

async function refreshSession() {
  const { data } = await db.auth.getSession();

  user = data.session?.user || null;

  await loadProfile();
  renderAccountButton();
}

// Manual WhatsApp OTP verifies the phone number, while Supabase Anonymous
// Sign-In creates the authenticated session required by the orders RLS rules.
// The verified customer record is saved only after OTP verification succeeds.
async function ensureCustomerSession() {
  customerSessionError = '';
  await refreshSession();
  return Boolean(user);
}

async function authSubmit(e) {
  e.preventDefault();

  if (!adminLoginMode) {
    const submit = $('authSubmit');
    submit.disabled = true;
    $('authMessage').textContent = '';

    try {
      if (!otpRequestId) {
        const name = $('authName').value.trim();
        const phone = $('authPhone').value.replace(/\D/g, '');
        if (name.length < 2 || phone.length !== 10) {
          $('authMessage').textContent = 'Enter your name and a valid 10-digit mobile number.';
          return;
        }
        const response = await fetch('/api/request-otp', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({name, phone})
        });
        const result = await readApiResponse(response);
        if (!response.ok) throw new Error(result.error || 'Could not request OTP.');
        otpRequestId = result.requestId;
        $('customerFields').classList.add('hidden');
        $('otpFields').classList.remove('hidden');
        $('authTitle').textContent = 'Verify mobile number';
        $('authSubmit').textContent = 'Verify OTP';
        $('otpRequestStatus').textContent = 'Your request is waiting. The store owner will send your code by SMS.';
        $('authOtp').focus();
      } else {
        const otp = $('authOtp').value.trim();
        if (!/^[0-9]{6}$/.test(otp)) throw new Error('Enter the 6-digit OTP.');
        const response = await fetch('/api/verify-otp', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({requestId:otpRequestId, otp})
        });
        const result = await readApiResponse(response);
        if (!response.ok) throw new Error(result.error || 'OTP verification failed.');
        if (!result.session?.access_token || !result.session?.refresh_token) {
          throw new Error('OTP was verified, but the server did not return a customer session. Please try again.');
        }
        const { error: sessionError } = await db.auth.setSession({
          access_token: result.session.access_token,
          refresh_token: result.session.refresh_token
        });
        if (sessionError) throw sessionError;

        customerDetails = {
          name: result.customer?.name || $('authName').value.trim(),
          phone: result.customer?.phone || $('authPhone').value.replace(/\D/g, '')
        };
        localStorage.setItem('liliya_customer', JSON.stringify(customerDetails));
        await refreshSession();
        renderAccountButton();
        $('authDialog').close();

        if (cart.length) openCheckout();
        else showNotice('Mobile verified', 'Your mobile number is verified. You can now open My Orders without requesting another OTP.');
      }
    } catch (error) {
      $('authMessage').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
    return;
  }

  const adminEmail = $('authEmail').value.trim();
  const adminPassword = $('authPassword').value;
  if (!adminEmail || !adminPassword) {
    $('authMessage').textContent = 'Enter the admin email and password.';
    return;
  }
  $('authMessage').textContent = 'Signing in...';
  const result = await db.auth.signInWithPassword({
    email: $('authEmail').value.trim(),
    password: $('authPassword').value
  });
  if (result.error) {
    $('authMessage').textContent = result.error.message;
    return;
  }
  await refreshSession();
  $('authDialog').close();
  showNotice('Admin signed in', 'Store management access is ready.');
}

async function handleAccount() {
  if (!user) {
    openAuth();
    return;
  }
  await switchView('orders');
  await loadMyOrders();
}

// ==========================================
// LOAD STORE
// ==========================================

async function loadStore() {
  $('loadStatus').textContent = 'Loading store...';
  const request = Promise.all([
    db.from('categories').select('*').eq('is_active', true).order('created_at'),
    db.from('products').select('*').eq('active', true).order('created_at', { ascending:false })
  ]);
  let catRes, prodRes;
  try {
    const result = await Promise.race([
      request,
      new Promise((_, reject) => setTimeout(() => reject(new Error('The store server did not respond within 15 seconds. Check the Supabase connection and try again.')), 15000))
    ]);
    [catRes, prodRes] = result;
  } catch (error) {
    console.error('Store loading failed:', error);
    categories = categories.length ? categories : [{id:'all',name:'All',name_gu:'બધી',icon:'🛍️'}];
    products = [];
    $('loadStatus').textContent = 'Store connection issue';
    renderCategories();
    renderProducts();
    applyTheme();
    showNotice('Store connection issue', error.message || 'Could not connect to the store. Please refresh and try again.');
    return;
  }
  categories = catRes.data || [];
  products = prodRes.data || [];
  if (!categories.length) categories = [{id:'all',name:'All',name_gu:'બધી',icon:'🛍️'}];
  $('loadStatus').textContent = catRes.error || prodRes.error ? 'Store connection issue' : 'Live products';
  if (catRes.error) console.error('Category load failed:', catRes.error);
  if (prodRes.error) console.error('Product load failed:', prodRes.error);
  if (catRes.error || prodRes.error) {
    showNotice('Store connection issue', catRes.error?.message || prodRes.error?.message || 'Products or categories could not load.');
  }
  if (selectedCategory !== 'all' && !categories.some(c => c.id === selectedCategory)) selectedCategory = 'all';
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
    <button class="category-card ${selectedCategory === c.id ? 'selected' : ''}" data-cat="${safe(c.id)}" style="--cat-color:${categoryColors(c)[0]};--cat-soft:${categoryColors(c)[1]};--cat-dark:${categoryColors(c)[2]}">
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

function renderProducts(){
 const query=$('searchInput').value.trim().toLowerCase(),category=categories.find(c=>c.id===selectedCategory);
 const list=products.filter(p=>(selectedCategory==='all'||p.category_id===selectedCategory||p.category===category?.name)&&productMatches(p,query)).filter(p=>p.active!==false);
 $('productCount').textContent=`${list.length} items`;
 $('productGrid').innerHTML=list.map(p=>{const image=p.image_url?`<img src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy" onerror="this.remove()">`:emojiFor(p.category);
 return `<article class="product-card" data-product-card="${safe(p.id)}" tabindex="0" role="button"><div class="product-visual">${image}</div><h3>${safe(language==='gu'?p.name_gu||p.name:p.name)}</h3><div class="product-unit">${safe(p.unit||'1 piece')}</div><div class="product-bottom"><span class="product-price">${money(p.price)}</span><button class="add-button" data-add="${safe(p.id)}" type="button">Choose</button></div></article>`;}).join('');
 $('emptyState').classList.toggle('hidden',list.length>0);
 document.querySelectorAll('[data-product-card]').forEach(card=>{card.addEventListener('click',e=>{if(!e.target.closest('button'))openProductDetails(card.dataset.productCard);});card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openProductDetails(card.dataset.productCard);}});});
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();openProductDetails(b.dataset.add);});
}

function isWeightProduct(p){return /(^|[^a-z])kg([^a-z]|$)|kilogram/i.test(String(p?.unit||''));}
function quantityStep(p){return isWeightProduct(p)?0.25:1;}
function formatQuantity(p,q){if(isWeightProduct(p)){const g=Math.round(q*1000);return g>=1000?(g/1000).toLocaleString('en-IN')+' kg':g+' g';}return (Number.isInteger(q)?String(q):String(q))+' × '+String(p?.unit||'unit');}
let selectedDetailProduct=null,selectedDetailQuantity=1;
function openProductDetails(id){
 const p=products.find(x=>x.id===id);if(!p)return;selectedDetailProduct=p;selectedDetailQuantity=isWeightProduct(p)?0.25:1;
 $('detailImage').src=p.image_url||'';$('detailImage').classList.toggle('hidden',!p.image_url);
 $('detailName').textContent=language==='gu'?p.name_gu||p.name:p.name;$('detailCategory').textContent=p.category||'Product';
 $('detailDescription').textContent=p.description||'Quality product sourced from local shops after your order.';
 $('detailPrice').textContent=money(p.price);$('detailUnit').textContent='per '+(p.unit||'unit');
 const opts=isWeightProduct(p)?[{q:.25,l:'250 g'},{q:.5,l:'500 g'},{q:.75,l:'750 g'},{q:1,l:'1 kg'},{q:2,l:'2 kg'},{q:5,l:'5 kg'}]:[{q:1,l:'1'},{q:2,l:'2'},{q:3,l:'3'},{q:4,l:'4'},{q:5,l:'5'}];
 $('detailQuantityOptions').innerHTML=opts.map(o=>`<button type="button" class="quantity-option ${o.q===selectedDetailQuantity?'selected':''}" data-detail-qty="${o.q}">${o.l}</button>`).join('');
 document.querySelectorAll('[data-detail-qty]').forEach(b=>b.onclick=()=>{selectedDetailQuantity=Number(b.dataset.detailQty);document.querySelectorAll('[data-detail-qty]').forEach(x=>x.classList.toggle('selected',x===b));updateDetailTotal();});
 updateDetailTotal();switchView('product');
}
function updateDetailTotal(){if(selectedDetailProduct)$('detailTotal').textContent=money(Number(selectedDetailProduct.price||0)*selectedDetailQuantity);}
function addToCart(id,quantity=1){
 const p=products.find(x=>x.id===id);if(!p)return;const item=cart.find(x=>x.id===id);
 if(!item)cart.push({id,quantity});else item.quantity=Number((item.quantity+quantity).toFixed(3));
 renderCart();const toast=$('cartToast');toast.textContent=p.name+' • '+formatQuantity(p,quantity)+' added to cart';toast.classList.add('visible');
 clearTimeout(window.__cartToastTimer);window.__cartToastTimer=setTimeout(()=>toast.classList.remove('visible'),2400);
}
function changeQty(id,direction){const item=cart.find(x=>x.id===id),p=products.find(x=>x.id===id);if(!item||!p)return;item.quantity=Number((item.quantity+direction*quantityStep(p)).toFixed(3));cart=cart.filter(x=>x.quantity>0.0001);renderCart();}
function cartSubtotal(){return cart.reduce((sum,item)=>{const p=products.find(x=>x.id===item.id);return sum+Number(p?.price||0)*item.quantity;},0);}

function cartTotal() {
  return cartSubtotal() + deliveryFee;
}

function renderDeliveryTotals() {
  const subtotal = cartSubtotal();
  if ($('cartTotal')) $('cartTotal').textContent = money(subtotal);
  if ($('checkoutSubtotal')) $('checkoutSubtotal').textContent = money(subtotal);
  if ($('deliveryFee')) $('deliveryFee').textContent =
    deliveryQuoteReady ? money(deliveryFee) : 'Calculating…';
  if ($('checkoutTotal')) $('checkoutTotal').textContent =
    deliveryQuoteReady ? money(cartTotal()) : money(subtotal);
}

async function calculateDelivery() {
  if (deliveryQuoteBusy) return;
  const village = $('deliveryVillage')?.value.trim() || '';
  const address = $('deliveryAddress')?.value.trim() || '';
  if (!village || (!address && !selectedDeliveryCoords)) {
    if (/^liliya\s*mota$/i.test(village)) { deliveryDistanceKm=0; deliveryFee=20; deliveryQuoteReady=true; $('deliveryQuoteStatus').textContent='Within Liliya Mota: flat ₹20 delivery.'; renderDeliveryTotals(); return; }
    $('deliveryQuoteStatus').textContent='Choose your location on the map or enter your address to calculate delivery.';
    return;
  }

  deliveryQuoteBusy = true;
  deliveryQuoteReady = false;
  if ($('deliveryQuoteStatus')) $('deliveryQuoteStatus').textContent = 'Calculating road distance...';
  renderDeliveryTotals();

  try {
    if (/^liliya\s*mota$/i.test(village) || /liliya\s*mota/i.test(address)) {
      deliveryDistanceKm = 0;
      deliveryFee = 20;
    } else {
      let destination = selectedDeliveryCoords;
      if (!destination) {
        const query = encodeURIComponent(address + ', ' + village + ', Amreli, Gujarat, India');
        const geoResponse = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + query, { headers: { 'Accept':'application/json' } });
        if (!geoResponse.ok) throw new Error('Address lookup is unavailable. Please try again.');
        const places = await geoResponse.json();
        if (!places.length) throw new Error('Could not find this delivery address. Add a nearby landmark or village name.');
        destination = [Number(places[0].lon), Number(places[0].lat)];
      }
      const routeUrl = 'https://router.project-osrm.org/route/v1/driving/' +
        LILIYA_ORIGIN.join(',') + ';' + destination.join(',') +
        '?overview=false&alternatives=false&steps=false';
      const routeResponse = await fetch(routeUrl);
      if (!routeResponse.ok) throw new Error('Road distance service is unavailable. Please try again.');
      const route = await routeResponse.json();
      if (route.code !== 'Ok' || !route.routes?.length) throw new Error('No driving route found for this address.');
      deliveryDistanceKm = route.routes[0].distance / 1000;
      deliveryFee = Math.ceil(deliveryDistanceKm) * 20;
    }

    deliveryQuoteReady = true;
    if ($('deliveryQuoteStatus')) {
      $('deliveryQuoteStatus').textContent = deliveryDistanceKm === 0
        ? 'Within Liliya Mota: flat ₹20 delivery'
        : 'One-way road distance: ' + deliveryDistanceKm.toFixed(1) +
          ' km. Delivery: ' + Math.ceil(deliveryDistanceKm) + ' × ₹20 = ' + money(deliveryFee);
    }
    renderDeliveryTotals();
  } catch (error) {
    deliveryQuoteReady = false;
    deliveryFee = 0;
    deliveryDistanceKm = 0;
    if ($('deliveryQuoteStatus')) $('deliveryQuoteStatus').textContent = error.message;
    renderDeliveryTotals();
  } finally {
    deliveryQuoteBusy = false;
  }
}

function renderCart(){
 const count=cart.length,label=String(count);
 $('cartCount').textContent=label;$('navCartCount').textContent=label;$('navCartCount').classList.toggle('hidden',count<=0);
 $('cartTotal').textContent=money(cartTotal());renderDeliveryTotals();
 if(!cart.length){$('cartItems').innerHTML='<p class="cart-empty">Your cart is empty.</p>';return;}
 $('cartItems').innerHTML=cart.map(item=>{const p=products.find(x=>x.id===item.id),image=p?.image_url?`<img class="cart-product-image" src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy" onerror="this.style.visibility='hidden'">`:'<span class="cart-product-image cart-product-placeholder">🛍️</span>';
 return `<div class="cart-row">${image}<div class="cart-row-name"><strong>${safe(p?.name||'Product')}</strong><small>${money(p?.price)} × ${safe(formatQuantity(p,item.quantity))}</small><strong class="cart-line-total">${money(Number(p?.price||0)*item.quantity)}</strong></div><div class="quantity-controls"><button data-minus="${safe(item.id)}" aria-label="Decrease quantity">−</button><strong>${safe(formatQuantity(p,item.quantity))}</strong><button data-plus="${safe(item.id)}" aria-label="Increase quantity">+</button></div></div>`;}).join('');
 document.querySelectorAll('[data-minus]').forEach(b=>b.onclick=()=>changeQty(b.dataset.minus,-1));document.querySelectorAll('[data-plus]').forEach(b=>b.onclick=()=>changeQty(b.dataset.plus,1));
}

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
// DELIVERY MAP AND LOCATION PICKER
// ==========================================
async function reverseGeocode(lat, lon) {
  const response = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=' + lat + '&lon=' + lon);
  if (!response.ok) throw new Error('Could not read this map location. You can type the address manually.');
  const data = await readApiResponse(response);
  const a = data.address || {};
  $('deliveryAddress').value = [a.house_number, a.road, a.neighbourhood, a.suburb].filter(Boolean).join(', ') || data.display_name || '';
  if (a.village || a.town || a.city) $('deliveryVillage').value = a.village || a.town || a.city;
  $('deliveryQuoteStatus').textContent = 'Location selected. Calculating delivery charge...';
  deliveryQuoteReady = false;
  deliveryFee = 0;
  renderDeliveryTotals();
  await calculateDelivery();
}

function initDeliveryMap() {
  if (!window.L || !$('deliveryMap')) return;
  if (!deliveryMap) {
    deliveryMap = L.map('deliveryMap').setView([21.53551, 71.36569], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(deliveryMap);
    deliveryMap.on('click', async event => {
      selectedDeliveryCoords = [event.latlng.lng, event.latlng.lat];
      if (deliveryMarker) deliveryMarker.setLatLng(event.latlng);
      else deliveryMarker = L.marker(event.latlng).addTo(deliveryMap);
      try { await reverseGeocode(event.latlng.lat, event.latlng.lng); }
      catch (error) { $('deliveryQuoteStatus').textContent = error.message; }
    });
  }
  setTimeout(() => deliveryMap.invalidateSize(), 150);
}

function useCurrentLocation() {
  if (!navigator.geolocation) {
    showNotice('Location unavailable', 'Your browser does not support location. Enter your address manually or choose on the map.');
    return;
  }
  $('deliveryQuoteStatus').textContent = 'Finding your current location...';
  navigator.geolocation.getCurrentPosition(async position => {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    selectedDeliveryCoords = [lon, lat];
    initDeliveryMap();
    deliveryMap.setView([lat, lon], 16);
    if (deliveryMarker) deliveryMarker.setLatLng([lat, lon]);
    else deliveryMarker = L.marker([lat, lon]).addTo(deliveryMap);
    try { await reverseGeocode(lat, lon); }
    catch (error) { $('deliveryQuoteStatus').textContent = error.message; }
  }, error => {
    $('deliveryQuoteStatus').textContent = error.code === 1
      ? 'Location permission was denied. Enter the address manually or choose on the map.'
      : 'Could not get your location. Try again or enter the address manually.';
  }, { enableHighAccuracy:true, timeout:15000, maximumAge:60000 });
}

// ==========================================
// CHECKOUT AND MANUAL UPI PAYMENT
// ==========================================

function openCheckout() {
  if (!cart.length) { showNotice('Empty cart', 'Add products before checkout.'); return; }
  const saved = pendingCheckoutData || {};
  pendingCheckoutData = null;
  pendingPayment = false;
  deliveryFee = saved.deliveryFee == null ? 20 : Number(saved.deliveryFee);
  deliveryDistanceKm = Number(saved.deliveryDistanceKm || 0);
  deliveryQuoteReady = saved.deliveryQuoteReady == null ? true : Boolean(saved.deliveryQuoteReady);
  $('deliveryQuoteStatus').textContent = deliveryQuoteReady
    ? (deliveryDistanceKm ? 'Road distance: '+deliveryDistanceKm.toFixed(1)+' km. Delivery: '+money(deliveryFee) : 'Within Liliya Mota: ₹20 delivery')
    : 'Choose your delivery location. The delivery fee will calculate automatically.';
  renderDeliveryTotals();
  $('deliveryName').value = saved.name || customerDetails?.name || '';
  $('deliveryPhone').value = saved.phone || customerDetails?.phone || '';
  $('deliveryAddress').value = saved.address || '';
  $('deliveryVillage').value = saved.village || 'Liliya Mota';
  $('deliveryLandmark').value = saved.landmark || '';
  selectedDeliveryCoords = saved.coords || null;
  const payment = saved.paymentMethod || 'cash_on_delivery';
  const paymentRadio = document.querySelector('input[name="paymentMethod"][value="'+payment+'"]');
  if (paymentRadio) paymentRadio.checked = true;
  setTimeout(() => {
    initDeliveryMap();
    if (selectedDeliveryCoords && deliveryMap) {
      const [lon,lat]=selectedDeliveryCoords; deliveryMap.setView([lat,lon],16);
      if (deliveryMarker) deliveryMarker.setLatLng([lat,lon]); else deliveryMarker=L.marker([lat,lon]).addTo(deliveryMap);
    }
  },250);
  $('payButton').textContent='Place order';
  $('checkoutDialog').showModal();
  if (!saved.deliveryQuoteReady && !selectedDeliveryCoords && /^liliya\s*mota$/i.test($('deliveryVillage').value.trim())) {
    deliveryFee=20; deliveryDistanceKm=0; deliveryQuoteReady=true;
    $('deliveryQuoteStatus').textContent='Within Liliya Mota: flat ₹20 delivery.';
    renderDeliveryTotals();
  }
}

function startManualPayment() {
  if (!deliveryQuoteReady) {
    showNotice('Calculate delivery first', 'Enter your address and tap Calculate delivery before payment.');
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

  if (!cart.length) { showNotice('Empty cart','Add products before checkout.'); return; }
  if (!deliveryQuoteReady) {
    showNotice('Calculate delivery first', 'Enter your address and tap Calculate delivery before placing the order.');
    return;
  }
  const customerName=$('deliveryName').value.trim();
  const customerPhone=$('deliveryPhone').value.replace(/\\D/g,'');
  if(customerName.length<2 || customerPhone.length!==10) {
    showNotice('Delivery details required','Enter the customer name and a valid 10-digit mobile number.');
    return;
  }
  customerDetails={name:customerName,phone:customerPhone};
  localStorage.setItem('liliya_customer',JSON.stringify(customerDetails));

  const button = $('payButton');
  button.disabled = true;
  button.textContent = 'Placing order...';

  try {
    if (!user) {
      const {data:anonymousSession,error:anonymousError}=await db.auth.signInAnonymously();
      if(anonymousError) throw new Error('Guest checkout could not start. Enable Anonymous Sign-Ins in Supabase Authentication settings. '+anonymousError.message);
      user=anonymousSession.user;
    }

    const orderItems = cart.map(item => ({
      product_id: item.id,
      quantity: item.quantity
    }));

    const paymentMethod = 'upi_after_confirmation';
    const { data: order, error: orderError } = await db
      .from('orders')
      .insert({
        user_id:user.id,
        total_amount:cartTotal(),
        status:'pending_availability',
        shipping_address:{
          name:$('deliveryName').value.trim(),
          phone:$('deliveryPhone').value.trim(),
          address:$('deliveryAddress').value.trim(),
          village:$('deliveryVillage').value.trim(),
          landmark:$('deliveryLandmark').value.trim(),
          latitude:selectedDeliveryCoords ? selectedDeliveryCoords[1] : null,
          longitude:selectedDeliveryCoords ? selectedDeliveryCoords[0] : null,
          delivery_fee:deliveryFee,
          road_distance_km:deliveryDistanceKm,
          payment_method:paymentMethod,
          payment_status:'pending_availability_confirmation'
        }
      })
      .select()
      .single();

    if (orderError) throw orderError;

    const rows = orderItems.map(item => {
      const product=products.find(p=>p.id===item.product_id);
      return {order_id:order.id,product_id:item.product_id,product_name:product?.name||'Product',unit_price:Number(product?.price||0),quantity:item.quantity};
    });

    const { error: itemsError } = await db
      .from('order_items')
      .insert(rows);

    if (itemsError) throw itemsError;

    cart = [];
    pendingPayment = false;
    renderCart();
    $('checkoutDialog').close();
    button.disabled = false;
    button.textContent = 'Place order';

    await loadMyOrders();
    showNotice(
      'Order received',
      'Your order has been sent to Liliya Mart. We will check product availability and confirm your order. After confirmation, pay by UPI. Order ID: ' + order.id
    );
  } catch (error) {
    console.error(error);
    button.disabled = false;
    button.textContent = 'Place order';
    showNotice('Order submission failed', error.message);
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

  $('myOrders').innerHTML = (data || []).map(order => {
    const status=String(order.status||'pending');
    const payButton=status==='confirmed'
      ? '<button class="primary-button order-upi-button" type="button" data-pay-order="'+safe(order.id)+'" data-pay-amount="'+Number(order.total_amount||0).toFixed(2)+'">Pay '+money(order.total_amount)+' by UPI</button>'
      : '';
    const paymentNote=status==='pending_availability'||status==='pending'
      ? '<small>Waiting for store availability confirmation. UPI payment will be available after confirmation.</small>'
      : status==='confirmed'
        ? '<small>Availability confirmed. Complete UPI payment to the store.</small>'
        : '';
    return `
      <div class="order-card">
        <div>
          <strong>Order ${safe(order.id.slice(0, 8))}</strong>
          <small>${new Date(order.created_at).toLocaleString()}</small>
          <small>${money(order.total_amount)}</small>
          ${paymentNote}
          ${payButton}
        </div>
        <span class="status-pill">${safe(status)}</span>
      </div>
    `;
  }).join('') || '<p>No orders yet.</p>';

  $('myOrders').querySelectorAll('[data-pay-order]').forEach(button => {
    button.addEventListener('click', () => {
      const orderId=button.dataset.payOrder;
      const amount=Number(button.dataset.payAmount);
      if(!Number.isFinite(amount)||amount<=0){showNotice('Invalid amount','Please contact Liliya Mart to confirm this order total.');return;}
      const params=new URLSearchParams({
        pa:UPI_ID,
        pn:STORE_NAME,
        am:amount.toFixed(2),
        cu:'INR',
        tn:'Liliya Mart '+orderId.slice(0,8)
      });
      const link=document.createElement('a');
      link.href='upi://pay?'+params.toString();
      link.click();
      showNotice('Complete UPI payment','Pay '+money(amount)+' to '+UPI_ID+' in your UPI app. After payment, return to Liliya Mart. The store will verify the payment manually.');
    });
  });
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
  await switchView('admin');
}

async function loadAdmin() {
  await Promise.all([
    loadAdminDashboard(),
    loadAdminProducts(),
    loadAdminCategories(),
    loadAdminOrders(),
    loadAdminCustomers(),
    loadOtpRequests()
  ]);
}

async function loadOtpRequests() {
  const host = $('adminOtpRequestList');
  if (!host) return;
  // Ask the protected server function to remove expired and completed requests.
  // The dashboard still filters by expiry if cleanup is temporarily unavailable.
  try {
    const { data: { session } } = await db.auth.getSession();
    if (session?.access_token) {
      await fetch('/api/cleanup-otp', {
        method:'POST',
        headers:{'Authorization':'Bearer ' + session.access_token}
      });
    }
  } catch (error) {
    console.warn('OTP cleanup will retry next time:', error);
  }

  const { data, error } = await db.from('otp_requests')
    .select('id,customer_name,phone,status,created_at,expires_at')
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', {ascending:false})
    .limit(30);
  if (error) {
    host.textContent = 'OTP requests unavailable: ' + error.message;
    return;
  }
  host.innerHTML = (data || []).map(r => `
    <div class="admin-row otp-request-row">
      <div>
        <strong>${safe(r.customer_name)} • ${safe(r.phone)}</strong>
        <small>${safe(r.status)} • ${new Date(r.created_at).toLocaleString()}</small>
      </div>
      <div class="admin-actions">
        <input aria-label="Six digit OTP for ${safe(r.phone)}" data-otp-code="${safe(r.id)}" inputmode="numeric" maxlength="6" placeholder="6-digit code" style="width:110px">
        <button data-send-otp="${safe(r.id)}" data-phone="${safe(r.phone)}" data-name="${safe(r.customer_name)}">Send SMS</button>
      </div>
    </div>
  `).join('') || '<p>No pending OTP requests.</p>';

  host.querySelectorAll('[data-send-otp]').forEach(button => {
    button.onclick = async () => {
      const id = button.dataset.sendOtp;
      const input = host.querySelector('[data-otp-code="' + id + '"]');
      const otp = input?.value.trim() || '';
      if (!/^[0-9]{6}$/.test(otp)) {
        showNotice('Enter OTP', 'Create a 6-digit code and enter it here, then tap Send SMS.');
        return;
      }
      button.disabled = true;
      try {
        const { data: { session } } = await db.auth.getSession();
        if (!session?.access_token) throw new Error('Admin session expired. Sign in again.');
        const response = await fetch('/api/set-otp', {
          method:'POST',
          headers:{'Content-Type':'application/json','Authorization':'Bearer ' + session.access_token},
          body:JSON.stringify({requestId:id, otp})
        });
        const result = await readApiResponse(response);
        if (!response.ok) throw new Error(result.error || 'Could not prepare OTP.');
        const message = encodeURIComponent('Hello ' + button.dataset.name + ', your Liliya Mart verification code is ' + otp + '. It expires in 5 minutes.');
        // Open the phone's default SMS app. The store owner must tap Send.
        window.location.href = 'sms:+91' + button.dataset.phone + '?body=' + message;
        showNotice('SMS ready', 'Your Messages app should open with the customer number and OTP. Tap Send there. The code expires in 5 minutes.');
        await loadOtpRequests();
      } catch (error) {
        showNotice('Could not prepare OTP', error.message);
      } finally {
        button.disabled = false;
      }
    };
  });
}

async function loadAdminDashboard() {
  const [ordersRes, productsRes, customersRes] = await Promise.all([
    db.from('orders').select('id,user_id,total_amount,status,created_at').order('created_at', {ascending:false}).limit(1000),
    db.from('products').select('id,stock_quantity,stock,active,is_available'),
    db.from('profiles').select('id,full_name,phone,is_banned').not('phone','is',null)
  ]);
  if (ordersRes.error || productsRes.error || customersRes.error) {
    $('adminStats').textContent = [ordersRes.error,productsRes.error,customersRes.error].filter(Boolean).map(e=>e.message).join(' • ');
    return;
  }
  const orders = ordersRes.data || [];
  const products = productsRes.data || [];
  const customers = customersRes.data || [];
  const customerById = new Map(customers.map(c=>[c.id,c]));
  const customerStats = new Map(customers.map(c=>[c.id,{customer:c,orders:0,cancelled:0,orderValue:0}]));
  orders.forEach(o=>{
    const row=customerStats.get(o.user_id);
    if(!row)return;
    row.orders++;
    if(['cancelled','canceled','rejected'].includes(String(o.status||'').toLowerCase()))row.cancelled++;
    if(['confirmed','delivered','completed'].includes(String(o.status||'').toLowerCase()))row.orderValue+=Number(o.total_amount||0);
  });
  const ranked=[...customerStats.values()];
  const topCustomers=ranked.filter(x=>x.orders>0).sort((a,b)=>b.orders-a.orders||b.orderValue-a.orderValue).slice(0,5);
  const cancellationLeaders=ranked.filter(x=>x.cancelled>0).sort((a,b)=>b.cancelled-a.cancelled||b.orders-a.orders).slice(0,5);

  const pending = orders.filter(o=>['pending','pending_availability'].includes(o.status)).length;
  const confirmed = orders.filter(o=>['confirmed','delivered','completed'].includes(o.status));
  const cancelledTotal = orders.filter(o=>['cancelled','canceled','rejected'].includes(String(o.status||'').toLowerCase())).length;
  const confirmedValue = confirmed.reduce((sum,o)=>sum+Number(o.total_amount||0),0);
  const lowStock = products.filter(p=>Number(p.stock_quantity ?? p.stock ?? 0)<=5 && p.active!==false).length;
  const cards = [
    ['Orders',orders.length],
    ['Awaiting review',pending],
    ['Cancelled orders',cancelledTotal],
    ['Confirmed / delivered',confirmed.length],
    ['Customers',customers.length],
    ['Products',products.length],
    ['Low stock (5 or less)',lowStock],
    ['Confirmed order value',money(confirmedValue)]
  ];
  $('adminStats').innerHTML = cards.map(([name,value])=>'<div class="admin-stat-card"><small>'+safe(name)+'</small><strong>'+safe(String(value))+'</strong></div>').join('');

  const rankingHtml=(rows,kind)=>rows.map((row,i)=>{
    const c=row.customer;
    return '<div class="admin-ranking-row"><span class="rank-number">'+(i+1)+'</span><div class="admin-ranking-person"><strong>'+safe(c.full_name||'Customer')+'</strong><small>'+safe(c.phone||'No phone')+' • '+row.orders+' orders • '+row.cancelled+' cancelled</small></div><strong>'+ (kind==='cancel' ? row.cancelled+' cancelled' : row.orders+' orders') +'</strong><button type="button" data-insight-customer="'+safe(c.id)+'">View</button></div>';
  }).join('')||'<p class="small-note">No customer order data yet.</p>';
  $('adminTopCustomers').innerHTML=rankingHtml(topCustomers,'orders');
  $('adminCancellationLeaders').innerHTML=rankingHtml(cancellationLeaders,'cancel');
  document.querySelectorAll('[data-insight-customer]').forEach(b=>b.onclick=()=>openCustomerManagement(b.dataset.insightCustomer));

  const days = [];
  for(let offset=6;offset>=0;offset--){
    const date=new Date(); date.setHours(0,0,0,0); date.setDate(date.getDate()-offset);
    const next=new Date(date); next.setDate(next.getDate()+1);
    const count=orders.filter(o=>{const d=new Date(o.created_at);return d>=date&&d<next;}).length;
    days.push({label:date.toLocaleDateString('en-IN',{weekday:'short'}),count});
  }
  const max=Math.max(1,...days.map(d=>d.count));
  $('adminWeekChart').innerHTML=days.map(d=>'<div class="week-bar-wrap"><strong>'+d.count+'</strong><div class="week-bar" style="height:'+Math.max(5,Math.round(d.count/max*90))+'px"></div><small>'+d.label+'</small></div>').join('');
}

async function loadAdminCustomers(focusId=null) {
  const host=$('adminCustomerList');
  if(!host)return;
  const [{data:customers,error},{data:orders, error:ordersError}] = await Promise.all([
    db.from('profiles').select('id,full_name,phone,is_banned').not('phone','is',null).order('full_name'),
    db.from('orders').select('id,user_id,total_amount,status,created_at').order('created_at',{ascending:false}).limit(1000)
  ]);
  if(error||ordersError){host.textContent='Customers unavailable: '+(error||ordersError).message;return;}
  const stats=new Map((customers||[]).map(c=>[c.id,{orders:0,cancelled:0,value:0,lastOrder:null}]));
  (orders||[]).forEach(o=>{
    const x=stats.get(o.user_id);if(!x)return;
    x.orders++;
    const status=String(o.status||'').toLowerCase();
    if(['cancelled','canceled','rejected'].includes(status))x.cancelled++;
    if(['confirmed','delivered','completed'].includes(status))x.value+=Number(o.total_amount||0);
    if(!x.lastOrder||new Date(o.created_at)>new Date(x.lastOrder))x.lastOrder=o.created_at;
  });
  const query=($('adminCustomerSearch')?.value||'').trim().toLowerCase();
  const rows=(customers||[]).filter(c=>(String(c.full_name||'')+' '+String(c.phone||'')).toLowerCase().includes(query));
  $('adminCustomerCount').textContent=(customers||[]).length+' total';
  host.innerHTML=rows.map(c=>{
    const x=stats.get(c.id)||{orders:0,cancelled:0,value:0,lastOrder:null};
    return '<div class="admin-customer-card'+(c.id===focusId?' customer-focus':'')+'"><div class="admin-customer-main"><strong>'+safe(c.full_name||'Customer')+'</strong><small>'+safe(c.phone||'No phone')+'</small><div class="customer-metrics"><span>'+x.orders+' orders</span><span>'+x.cancelled+' cancelled</span><span>'+money(x.value)+' confirmed value</span></div><small>'+(x.lastOrder?'Last order: '+new Date(x.lastOrder).toLocaleDateString('en-IN'):'No orders yet')+'</small><small class="'+(c.is_banned?'admin-warning':'customer-active')+'">'+(c.is_banned?'BLOCKED':'ACTIVE')+'</small></div><div class="admin-actions"><button data-customer-orders="'+safe(c.id)+'">Order history</button><button class="'+(c.is_banned?'unban-button':'ban-button')+'" data-ban-customer="'+safe(c.id)+'" data-banned="'+(c.is_banned?'true':'false')+'">'+(c.is_banned?'Unblock customer':'Block customer')+'</button></div></div>';
  }).join('')||'<p>No customers found.</p>';
  host.querySelectorAll('[data-customer-orders]').forEach(b=>b.onclick=()=>showCustomerOrders(b.dataset.customerOrders));
  host.querySelectorAll('[data-ban-customer]').forEach(b=>b.onclick=()=>setCustomerBan(b.dataset.banCustomer,b.dataset.banned!=='true'));
  if(focusId){const focused=host.querySelector('.customer-focus');if(focused)focused.scrollIntoView({behavior:'smooth',block:'center'});}
}

async function openCustomerManagement(profileId) {
  document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x.dataset.tab==='adminCustomers'));
  document.querySelectorAll('.admin-tab').forEach(x=>x.classList.toggle('hidden',x.id!=='adminCustomers'));
  await loadAdminCustomers(profileId);
  resizeActiveView();
  $('adminCustomerList').scrollIntoView({behavior:'smooth',block:'start'});
}

async function setCustomerBan(profileId, shouldBan) {
  if(!profile?.is_admin)return;
  const action=shouldBan?'ban':'unban';
  if(!confirm((shouldBan?'Block':'Restore')+' this customer? '+(shouldBan?'They will be prevented from requesting OTP and placing orders.':'They will be allowed to order again.')))return;
  const {error}=await db.from('profiles').update({is_banned:shouldBan}).eq('id',profileId);
  if(error){showNotice('Could not '+action+' customer',error.message);return;}
  await loadAdminCustomers();
  showNotice(shouldBan?'Customer blocked':'Customer restored',shouldBan?'This customer is now blocked.':'This customer can order again.');
}

async function showCustomerOrders(profileId) {
  const {data:orders,error}=await db.from('orders').select('id,total_amount,status,created_at,shipping_address').eq('user_id',profileId).order('created_at',{ascending:false}).limit(100);
  if(error){showNotice('Could not load customer orders',error.message);return;}
  const total=(orders||[]).reduce((sum,o)=>sum+Number(o.total_amount||0),0);
  showNotice('Customer order history',(orders||[]).length+' orders • Total order value '+money(total)+'\\n'+(orders||[]).map(o=>String(o.id).slice(0,8)+' • '+o.status+' • '+money(o.total_amount)+' • '+new Date(o.created_at).toLocaleDateString('en-IN')).join('\\n'));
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
      <div class="admin-product-info">
        ${p.image_url ? '<img class="admin-product-thumb" src="' + safe(p.image_url) + '" alt="">' : '<span class="admin-product-thumb admin-product-placeholder">🛍️</span>'}
        <div><strong>${safe(p.name)}</strong>
        <small>${money(p.price)} • Admin stock: ${Number(p.stock_quantity ?? p.stock ?? 0)} • ${p.is_available === false ? 'Unavailable' : 'Available'}</small>
        </div>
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
  const [{ data: orders, error }, { data: items }, { data: productRows }] = await Promise.all([
    db.from('orders').select('*').order('created_at', { ascending:false }).limit(200),
    db.from('order_items').select('*'),
    db.from('products').select('id,name,unit,price')
  ]);
  if (error) { $('adminOrderList').textContent = error.message; return; }

  const customerIds=[...new Set((orders||[]).map(o=>o.user_id).filter(Boolean))];
  const {data: customerRows}=customerIds.length
    ? await db.from('profiles').select('id,full_name,phone,is_banned').in('id',customerIds)
    : {data:[]};
  const customerById=new Map((customerRows||[]).map(c=>[c.id,c]));
  const productById = new Map((productRows || []).map(p => [p.id, p]));
  const itemsByOrder = new Map();
  (items || []).forEach(item => {
    if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
    itemsByOrder.get(item.order_id).push(item);
  });

  $('adminOrderList').innerHTML = (orders || []).map(o => {
    const lines = (itemsByOrder.get(o.id) || []).map(item => {
      const p = productById.get(item.product_id);
      return '<small>• ' + safe(p?.name || 'Product') + ' × ' +
        safe(p ? formatQuantity(p, Number(item.quantity)) : String(item.quantity)) +
        (p?.price != null ? ' — ' + money(p.price * item.quantity) : '') + '</small>';
    }).join('');
    const status = o.status || 'pending';
    const customer=customerById.get(o.user_id);
    const canCancel=!['cancelled','delivered','completed'].includes(status);
    const nextAction=status==='pending_availability'||status==='pending'
      ? '<button data-order-status="'+safe(o.id)+'" data-status="confirmed">Confirm available</button>'
      : status==='confirmed'
        ? '<button data-order-status="'+safe(o.id)+'" data-status="delivered">Mark delivered</button>'
        : '';
    return '<div class="order-card"><div><strong>Order ' + safe(String(o.id).slice(0,8)) +
      '</strong><small>' + safe(new Date(o.created_at).toLocaleString()) +
      '</small><small>Customer: ' + safe(customer?.full_name || 'Customer') + ' • ' + safe(customer?.phone || 'Phone unavailable') + '</small>' +
      '<small>Total: ' + money(o.total_amount) + '</small>' +
      '<div class="order-line-items">' + (lines || '<small>Items unavailable</small>') + '</div>' +
      '<small>Delivery: ' + safe(o.shipping_address || '') + '</small>' +
      (customer?.is_banned?'<small class="admin-warning">Customer is blocked</small>':'') +
      '</div><div class="admin-actions"><span class="status-pill">' + safe(status) + '</span>' +
      nextAction + (canCancel?'<button data-order-status="' + safe(o.id) + '" data-status="cancelled">Cancel</button>':'') +
      '</div></div>';
  }).join('') || '<p>No orders yet.</p>';

  document.querySelectorAll('[data-order-status]').forEach(b => {
    b.onclick = () => updateOrderStatus(b.dataset.orderStatus, b.dataset.status);
  });
}

async function updateOrderStatus(id, status) {
  if (!profile?.is_admin) return;
  if(status==='cancelled' && !confirm('Cancel this order?')) return;
  const { error } = await db.from('orders').update({ status }).eq('id', id);
  if (error) { showNotice('Could not update order', error.message); return; }
  await loadAdminOrders();
  showNotice('Order updated', status === 'confirmed' ? 'Availability confirmed. Collect payment from the customer next.' : status === 'delivered' ? 'Order marked as delivered.' : 'Order cancelled.');
}

function editProduct(id) {
  editingType = 'product';
  const p = products.find(x => x.id === id);
  $('editTitle').textContent = p ? 'Edit product' : 'Add product';
  $('editId').value = p?.id || '';
  $('editProductFields').classList.remove('hidden');
  $('editCategoryFields').classList.add('hidden');
  $('pCategory').innerHTML = categories.filter(c => c.id !== 'all')
    .map(c => '<option value="' + safe(c.id) + '">' + safe(c.name) + '</option>').join('');
  $('pName').value = p?.name || '';
  $('pNameGu').value = p?.name_gu || '';
  $('pCategory').value = p?.category_id || '';
  $('pPrice').value = p?.price ?? '';
  $('pUnit').value = p?.unit || '1 piece';
  $('pStock').value = p?.stock_quantity ?? p?.stock ?? 0;
  $('pImage').value = p?.image_url || '';
  $('pImageFile').value = '';
  $('pImagePreview').src = p?.image_url || '';
  $('pImagePreview').classList.toggle('hidden', !p?.image_url);
  $('pDescription').value = p?.description || '';
  $('pActive').checked = p ? p.active !== false && p.is_available !== false : true;
  $('editDialog').showModal();
}

function editCategory(id) {
  editingType = 'category';
  const c = categories.find(x => x.id === id);
  $('editTitle').textContent = c ? 'Edit category' : 'Add category';
  $('editId').value = c?.id || '';
  $('editProductFields').classList.add('hidden');
  $('editCategoryFields').classList.remove('hidden');
  $('cName').value = c?.name || '';
  $('cNameGu').value = c?.name_gu || '';
  $('cIcon').value = c?.icon || '🛍️';
  $('cColor').value = /^#[0-9a-f]{6}$/i.test(c?.theme_color || '') ? c.theme_color : '#258348';
  $('cActive').checked = c ? c.is_active !== false : true;
  $('editDialog').showModal();
}

async function uploadProductPhoto() {
  const file=$('pImageFile').files?.[0];
  if(!file)return $('pImage').value.trim()||null;
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('Choose a JPG, PNG or WebP image.');
  if(file.size>5*1024*1024)throw new Error('Product photo must be 5 MB or smaller.');
  if(!profile?.is_admin)throw new Error('Admin sign-in required to upload product photos.');
  const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
  const path=Date.now()+'-'+crypto.randomUUID()+'.'+extension;
  const {error}=await db.storage.from('product-images').upload(path,file,{contentType:file.type,upsert:false});
  if(error)throw new Error('Photo upload failed: '+error.message+' Make sure the admin-upgrade.sql storage setup has been run.');
  const {data}=db.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

async function saveEditor(e) {
  e.preventDefault();
  if (!profile?.is_admin) return;
  const id = $('editId').value;
  let table, payload;
  if (editingType === 'product') {
    const categoryId = $('pCategory').value;
    const category = categories.find(c => c.id === categoryId);
    const active = $('pActive').checked;
    const stock = Number($('pStock').value || 0);
    let imageUrl;
    try { imageUrl = await uploadProductPhoto(); }
    catch(error) { showNotice('Photo upload failed',error.message); return; }
    payload = {
      name:$('pName').value.trim(), name_gu:$('pNameGu').value.trim() || null,
      category_id:categoryId || null, category:category?.name || null,
      price:Number($('pPrice').value), unit:$('pUnit').value.trim() || '1 piece',
      stock_quantity:stock, stock:stock, image_url:imageUrl,
      description:$('pDescription').value.trim() || null, active:active, is_available:active
    };
    table = 'products';
    if (!payload.name || !Number.isFinite(payload.price) || payload.price < 0) {
      showNotice('Check product details', 'Enter a product name and valid price.'); return;
    }
  } else {
    payload = {
      name:$('cName').value.trim(), name_gu:$('cNameGu').value.trim() || null,
      icon:$('cIcon').value.trim() || '🛍️', theme_color:$('cColor').value,
      is_active:$('cActive').checked
    };
    table = 'categories';
    if (!payload.name) { showNotice('Category name required', 'Enter a category name.'); return; }
  }
  const result = id ? await db.from(table).update(payload).eq('id', id) : await db.from(table).insert(payload);
  if (result.error) { showNotice('Could not save', result.error.message); return; }
  $('editDialog').close();
  await loadStore();
  await loadAdmin();
  showNotice('Saved', 'Your changes have been saved.');
}

async function deleteProduct(id) {
  if (!profile?.is_admin || !confirm('Delete this product?')) return;
  const { error } = await db.from('products').delete().eq('id', id);
  if (error) { showNotice('Could not delete product', error.message); return; }
  await loadStore(); await loadAdminProducts();
}

async function deleteCategory(id) {
  if (!profile?.is_admin || !confirm('Delete this category? Products linked to it may prevent deletion.')) return;
  const { error } = await db.from('categories').delete().eq('id', id);
  if (error) { showNotice('Could not delete category', error.message); return; }
  selectedCategory = 'all'; await loadStore(); await loadAdminCategories();
}

let activeView = 'cart';
const viewOrder = ['home','cart','orders','admin','product'];

function resizeActiveView() {
  const index=viewOrder.indexOf(activeView);
  const activePanel=document.querySelectorAll('.app-view')[index];
  if(!activePanel)return;
  requestAnimationFrame(()=>$('viewTrack').style.height=activePanel.scrollHeight+'px');
}

async function switchView(view) {
  if (!viewOrder.includes(view)) view = 'home';
  activeView = view;
  const index = viewOrder.indexOf(view);
  $('viewTrack').style.transform = 'translate3d(-' + (index * 20) + '%,0,0)';
  document.querySelectorAll('.app-view').forEach((panel, i) => {
    const isActive = i === index;
    panel.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    panel.inert = !isActive;
  });
  document.querySelectorAll('.bottom-nav .nav-item').forEach(button => {
    button.classList.toggle('active', button.id === ({
      home:'homeNav', cart:'cartNav', orders:'ordersNav', admin:'adminNav'
    })[view]);
  });
  resizeActiveView();
  window.scrollTo({top:0, behavior:'instant'});
}

async function navigateToView(view) {
  if (view === 'orders') {
    if (!user) {
      openAuth();
      return;
    }
    await switchView('orders');
    await loadMyOrders();
    return;
  }
  if (view === 'admin') {
    await adminCheck();
    return;
  }
  await switchView(view);
}

function bindEvents() {
  $('authForm').addEventListener('submit', authSubmit);
  $('backToPhone').addEventListener('click', () => {
    otpRequestId = null;
    $('otpFields').classList.add('hidden');
    $('customerFields').classList.remove('hidden');
    $('authTitle').textContent = 'Customer login';
    $('authSubmit').textContent = 'Request OTP';
    $('authMessage').textContent = '';
    $('otpRequestStatus').textContent = '';
  });
  $('checkoutForm').addEventListener('submit', submitManualOrder);
  $('editForm').addEventListener('submit', saveEditor);
  $('authSwitch').addEventListener('click', () => {
    adminLoginMode = !adminLoginMode;
    otpRequestId = null;
    $('customerFields').classList.toggle('hidden', adminLoginMode);
    $('otpFields').classList.add('hidden');
    $('adminFields').classList.toggle('hidden', !adminLoginMode);
    $('authTitle').textContent = adminLoginMode ? 'Admin sign in' : 'Customer login';
    $('authSubmit').textContent = adminLoginMode ? 'Sign in' : 'Request OTP';
    $('authSwitch').textContent = adminLoginMode ? 'Back to customer login' : 'Admin sign in';
    $('authMessage').textContent = '';
  });
  $('accountButton').addEventListener('click', handleAccount);
  $('checkoutButton').addEventListener('click', openCheckout);
  $('detailAddButton').addEventListener('click', () => { if (!selectedDetailProduct) return; addToCart(selectedDetailProduct.id, selectedDetailQuantity); switchView('cart'); });
  $('detailBackButton').addEventListener('click', () => switchView('home'));
  $('useCurrentLocation').addEventListener('click', useCurrentLocation);
  $('deliveryVillage').addEventListener('change', () => { selectedDeliveryCoords = null; calculateDelivery(); });
  $('deliveryVillage').addEventListener('blur', () => calculateDelivery());
  $('deliveryAddress').addEventListener('input', () => { selectedDeliveryCoords = null; deliveryQuoteReady = false; deliveryFee = 0; renderDeliveryTotals(); });
  $('deliveryAddress').addEventListener('blur', () => calculateDelivery());
  $('languageToggle').addEventListener('click', () => setLanguage(language === 'en' ? 'gu' : 'en'));
  $('searchInput').addEventListener('input', renderProducts);
  $('homeNav').addEventListener('click', () => navigateToView('home'));
  $('cartNav').addEventListener('click', () => navigateToView('cart'));
  $('ordersNav').addEventListener('click', () => navigateToView('orders'));
  $('adminNav').addEventListener('click', () => navigateToView('admin'));
  $('closeOrders').addEventListener('click', () => switchView('home'));
  $('logoutCustomer').addEventListener('click', logoutCustomer);
  $('closeAdmin').addEventListener('click', () => switchView('home'));
  $('addProduct').addEventListener('click', () => editProduct(null));
  $('addCategory').addEventListener('click', () => editCategory(null));
  $('pImageFile').addEventListener('change', () => {
    const file=$('pImageFile').files?.[0];
    if(!file){$('pImagePreview').classList.add('hidden');return;}
    $('pImagePreview').src=URL.createObjectURL(file);
    $('pImagePreview').classList.remove('hidden');
  });
  $('adminCustomerSearch').addEventListener('input', () => loadAdminCustomers());
  $('manageCustomersFromDashboard').addEventListener('click', () => openCustomerManagement(null));

  let touchStartX=0, touchStartY=0;
  $('viewTrack').addEventListener('touchstart',event=>{
    const t=event.changedTouches[0];touchStartX=t.clientX;touchStartY=t.clientY;
  },{passive:true});
  $('viewTrack').addEventListener('touchend',event=>{
    const t=event.changedTouches[0];
    const dx=t.clientX-touchStartX,dy=t.clientY-touchStartY;
    if(Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.25)return;
    const nextIndex=Math.max(0,Math.min(viewOrder.length-1,viewOrder.indexOf(activeView)+(dx<0?1:-1)));
    if(nextIndex!==viewOrder.indexOf(activeView))navigateToView(viewOrder[nextIndex]);
  },{passive:true});
  // Delegate close-button clicks so dialogs opened later are always closable.
  document.addEventListener('click', event => {
    const closeButton = event.target.closest('[data-close]');
    if (closeButton) {
      event.preventDefault();
      event.stopPropagation();
      closeDialog(closeButton.dataset.close);
    }
  });
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', async () => {
    document.querySelectorAll('[data-tab]').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    document.querySelectorAll('.admin-tab').forEach(x => x.classList.add('hidden'));
    $(b.dataset.tab).classList.remove('hidden');
    if (b.dataset.tab === 'adminOtpRequests') await loadOtpRequests();
    if (b.dataset.tab === 'adminDashboard') await loadAdminDashboard();
    if (b.dataset.tab === 'adminCustomers') await loadAdminCustomers();
    if (b.dataset.tab === 'adminOrders') await loadAdminOrders();
    resizeActiveView();
  }));
  db.auth.onAuthStateChange(async () => { await refreshSession(); });
}

async function logoutCustomer() {
  const { error } = await db.auth.signOut({ scope: 'local' });
  if (error) {
    showNotice('Could not log out', error.message);
    return;
  }
  user = null;
  profile = null;
  renderAccountButton();
  await switchView('home');
  showNotice('Logged out', 'You are signed out. Your customer profile and all past orders are safely saved. Sign in again with the same verified mobile number to see them.');
}

async function initStore() {
  $('year').textContent = new Date().getFullYear();
  await switchView('cart');
  renderCart();
  bindEvents();
  await refreshSession();
  await loadStore();
}

document.addEventListener('DOMContentLoaded', initStore);
