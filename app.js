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
      ? 'The server returned the website page instead of JSON. Please wait for the latest deployment and try again.'
      : 'The server returned an unreadable response. Please try again later.');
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
let customBuilders = {};
let topSellingIds = [];
let storeSettings={company_name:'Liliya Mart',contact_phone:'',contact_email:'',business_address:'Liliya Mota, Amreli, Gujarat, India'};
let productSort = 'recommended';
let shops = [];
let dailyVegPrices = {};
let selectedVegOption = null;
let liveBanners = [], liveDiscounts = [], bannerRotationTimer = null, promotionBoundaryTimer = null, currentBannerIndex = 0;
let ownerShop = null;
let ownerProducts = [];
let selectedShopFilter = 'all';
let selectedShopCategory = 'all';
let selectedCategory = 'all';
let cart = [];
let requestedCart = [];
let myProductRequests = [];
let user = null;
let profile = null;
let selectedDeliveryCoords = null;
let deliveryMap = null;
let deliveryMarker = null;
let customerDetails = JSON.parse(localStorage.getItem('liliya_customer') || 'null');
let editingType = 'product';
let editingProductShopId = null;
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
  return ['#258348','#e5f5e9','#155c32'];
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
// ADMIN AUTHENTICATION
// Customers use guest checkout and never need an OTP or customer login.

function openAuth() {
  $('authTitle').textContent = 'Admin sign in';
  $('authEmail').value = '';
  $('authPassword').value = '';
  $('authMessage').textContent = '';
  $('authSubmit').disabled = false;
  $('authSubmit').textContent = 'Sign in';
  if (!$('authDialog').open) $('authDialog').showModal();
}

let customerAuthMode = 'signup';
function setCustomerAuthMode(mode) {
  customerAuthMode=mode;
  const isSignup=mode==='signup'||mode==='shop_signup', isShop=mode==='shop_signup';
  $('customerAuthTitle').textContent=isShop?'Register your shop':isSignup?'Create your account':'Customer login';
  $('customerAuthSubmit').textContent=isShop?'Register shop':isSignup?'Create account':'Sign in';
  $('customerAuthMode').textContent=isSignup?'Already have an account? Sign in':'Create a new account';
  $('customerNameField').classList.toggle('hidden',!isSignup);
  $('customerPhoneField').classList.toggle('hidden',!isSignup);
  $('ownerShopNameField').classList.toggle('hidden',!isShop);
  $('ownerShopAddressField').classList.toggle('hidden',!isShop);
  $('customerName').required=isSignup;
  $('customerPhone').required=isSignup;
  $('ownerShopName').required=isShop;
  $('ownerShopAddress').required=isShop;
  $('customerPassword').autocomplete=isSignup?'new-password':'current-password';
  $('customerAuthMessage').textContent='';
}
function openCustomerAuth() {
  $('customerAuthForm').reset();
  setCustomerAuthMode('signup');
  if (!$('customerAuthDialog').open) $('customerAuthDialog').showModal();
}
async function customerAuthSubmit(e) {
  e.preventDefault();
  const email=$('customerEmail').value.trim(), password=$('customerPassword').value;
  if(customerAuthMode==='login') ownerShop=null;
  const fullName=$('customerName').value.trim(), phone=$('customerPhone').value.trim();
  const shopName=$('ownerShopName').value.trim(), shopAddress=$('ownerShopAddress').value.trim();
  const isSignup=customerAuthMode!=='login', isShopSignup=customerAuthMode==='shop_signup';
  const button=$('customerAuthSubmit');
  if(!email || password.length<6){$('customerAuthMessage').textContent='Enter a valid email and password (at least 6 characters).';return;}
  if(isSignup && (!fullName || !/^[0-9+() -]{10,16}$/.test(phone))){$('customerAuthMessage').textContent='Enter your full name and a valid phone number.';return;}
  if(isShopSignup && (!shopName || !shopAddress)){$('customerAuthMessage').textContent='Enter your shop name and full address.';return;}
  button.disabled=true;
  $('customerAuthMessage').textContent=customerAuthMode==='login'?'Signing in...':'Creating account...';
  try {
    const result=customerAuthMode==='login'
      ? await db.auth.signInWithPassword({email,password})
      : await db.auth.signUp({email,password,options:{data:{full_name:fullName,phone}}});
    if(result.error) throw result.error;
    if(isSignup && !result.data.session) {
      $('customerAuthMessage').textContent='Supabase email confirmation is still enabled. Turn OFF Confirm email to register without verification.';
      return;
    }
    await refreshSession();
    if(isShopSignup) {
      const {error:shopError}=await db.from('shops').insert({owner_id:user.id,name:shopName,phone,address:shopAddress,village:'Liliya Mota',status:'pending'});
      if(shopError) throw shopError;
    } else if(customerAuthMode==='signup') {
      await loadProfile();
    }
    $('customerAuthDialog').close();
    if (profile?.is_admin) {
      await loadAdmin();
      await switchView('admin');
      showNotice('Admin signed in','Welcome back. Store management is ready.');
    } else if (isShopSignup || customerAuthMode==='login') {
      await loadOwnerPortal();
      if(ownerShop) showNotice(ownerShop.status==='active'?'Shop owner signed in':'Shop application pending',ownerShop.status==='active'?'You can manage your own products.':'Your shop will be visible after admin approval.');
      else showNotice(isShopSignup?'Shop application submitted':'Welcome back',isShopSignup?'Your shop will appear after admin approval.':'You are signed in to Liliya Mart.');
    } else {
      showNotice('Account created','You are signed in to Liliya Mart.');
    }
  } catch(error) {
    $('customerAuthMessage').textContent=String(error.message||'Could not sign in.').toLowerCase().includes('email rate limit exceeded')?'Supabase email rate limit reached. Wait before trying to register again, or sign in if this email already has an account.':(error.message||'Could not sign in.');
  } finally {button.disabled=false;}
}


async function loadProfile() {
  if (!user) { profile = null; return; }
  const { data, error } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) console.error(error);
  profile = data || null;
}

function renderAccountButton() {
  $('customerLoginButton').textContent = profile?.is_admin ? 'Admin' : (ownerShop ? 'My Shop' : (user ? 'Account' : 'Login'));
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
  const submit = $('authSubmit');
  const adminEmail = $('authEmail').value.trim();
  const adminPassword = $('authPassword').value;
  if (!adminEmail || !adminPassword) {
    $('authMessage').textContent = 'Enter the admin email and password.';
    return;
  }
  submit.disabled = true;
  $('authMessage').textContent = 'Signing in...';
  try {
    const result = await db.auth.signInWithPassword({email:adminEmail,password:adminPassword});
    if (result.error) throw result.error;
    await refreshSession();
    if (!profile?.is_admin) {
      await db.auth.signOut({scope:'local'});
      await refreshSession();
      throw new Error('This account does not have admin access.');
    }
    $('authDialog').close();
    await loadAdmin();
    await switchView('admin');
    showNotice('Admin signed in', 'Store management access is ready.');
  } catch (error) {
    $('authMessage').textContent = error.message || 'Could not sign in.';
  } finally {
    submit.disabled = false;
  }
}

async function handleAccount() {
  if (profile?.is_admin) {
    await loadAdmin();
    await switchView('admin');
    return;
  }
  if (ownerShop) { await loadOwnerPortal(); return; }
  openCustomerAuth();
}

function indiaDateKey(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function indiaHour(){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());return Number(p.find(x=>x.type==='hour')?.value||0);}
function isVegetableProduct(p){const c=categories.find(x=>x.id===p?.category_id);return /vegetable|શાકભાજી|ભાજી/i.test([c?.name,c?.name_gu,p?.category,p?.name].join(' '));}
function vegetableShopOpen(){const h=indiaHour();return h>=9&&h<20;}
function dailyVegPrice(p){return dailyVegPrices[p?.id]||null;}
async function loadDailyVegPrices(){const ids=products.filter(isVegetableProduct).map(p=>p.id);if(!ids.length){dailyVegPrices={};return;}const {data,error}=await db.from('vegetable_daily_prices').select('product_id,price,is_available,price_options,bulk_discount_min_grams,bulk_discount_per_kg').eq('effective_date',indiaDateKey()).in('product_id',ids);if(error){console.error(error);dailyVegPrices={};return;}dailyVegPrices=Object.fromEntries((data||[]).map(x=>[x.product_id,x]));}
const VEG_QUANTITY_PRESETS=[50,100,250,500,1000,2000,3000,4000,5000];
function vegLabel(g){return g>=1000?(g/1000)+' kg':g+' g';}
function vegOptions(p){const row=dailyVegPrices[p?.id];if(!row||row.is_available===false)return [];return (row.price_options||[]).filter(x=>Number(x.grams)>0&&Number.isFinite(Number(x.price))&&Number(x.price)>=0).sort((a,b)=>Number(a.grams)-Number(b.grams));}
function vegPriceQuote(p,grams){
 const options=vegOptions(p),g=Math.max(1,Number(grams)||0);if(!options.length)return null;
 const exact=options.find(x=>Number(x.grams)===g);
 const basis=exact||options.filter(x=>Number(x.grams)<=g).slice(-1)[0]||options[0];
 const regularTotal=exact?Number(exact.price):Number(basis.price)*(g/Number(basis.grams));
 const row=dailyVegPrices[p?.id]||{},minGrams=Number(row.bulk_discount_min_grams||0),discountPerKg=Number(row.bulk_discount_per_kg||0);
 const discount=minGrams>0&&discountPerKg>0&&g>=minGrams?discountPerKg*(g/1000):0;
 const total=Math.max(0,regularTotal-discount);
 return {total:Number(total.toFixed(2)),regularTotal:Number(regularTotal.toFixed(2)),discount:Number(discount.toFixed(2)),basisGrams:Number(basis.grams),basisPrice:Number(basis.price),unitPricePerKg:Number((total/(g/1000)).toFixed(4)),exact:!!exact};
}
function vegDiscountBadge(p){
 const row=dailyVegPrices[p?.id]||{},min=Number(row.bulk_discount_min_grams||0),off=Number(row.bulk_discount_per_kg||0);
 return min>0&&off>0?'<span class="veg-discount-badge">Save '+money(off)+'/kg</span>':'';
}
function vegPriceSummary(p){
 const options=vegOptions(p);if(!options.length)return '<span class="product-offer-note">Today\'s price not updated</span>';
 return '<span class="product-price veg-price-list">'+options.map(x=>'<span class="veg-price-tier">'+money(x.price)+' / '+vegLabel(Number(x.grams))+'</span>').join('')+'</span>';
}

// LOAD STORE
// ==========================================

async function loadStore() {
  $('loadStatus').textContent = 'Loading store...';
  const request = Promise.all([
    db.from('categories').select('*').eq('is_active', true).order('created_at'),
    db.from('products').select('*').eq('active', true).order('created_at', { ascending:false }),
    db.from('shops').select('*').eq('status','active').order('name'),
    db.from('product_popularity').select('product_id,total_quantity,order_count').order('total_quantity',{ascending:false}).limit(20)
  ]);
  let catRes, prodRes, shopRes, popularityRes;
  try {
    const result = await Promise.race([
      request,
      new Promise((_, reject) => setTimeout(() => reject(new Error('The store server did not respond within 15 seconds. Check the Supabase connection and try again.')), 15000))
    ]);
    [catRes, prodRes, shopRes, popularityRes] = result;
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
  await loadDailyVegPrices();
  const builderRes = await db.from('product_custom_builders').select('*').in('product_id', products.map(p=>p.id));
  customBuilders = Object.fromEntries((builderRes.data||[]).map(row=>[row.product_id,{option_groups:row.option_groups||[],combinations:row.combinations||[]} ]));
  shops = shopRes?.data || [];
  topSellingIds = popularityRes?.error ? [] : (popularityRes?.data || []).map(x=>x.product_id);
  renderShopDirectory();
  await loadLivePromotions();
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
  renderProducts('topBuyingGrid','topBuyingCount','topBuyingEmpty');
  applyTheme();
  // Recalculate Home panel height after async products/categories load.
  resizeActiveView();
}

// ==========================================

/* BANNERS AND DISCOUNT CAMPAIGNS */
function localDateInput(value){const d=value?new Date(value):new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function promotionWindow(start,end){const a=new Date(start),b=new Date(end);if(!start||!end||!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime())||b<=a)throw new Error('End time must be later than start time.');return{starts_at:a.toISOString(),ends_at:b.toISOString()};}
async function loadLivePromotions(){
 const [b,d]=await Promise.all([db.from('promotional_banners').select('*').eq('is_active',true).order('sort_order'),db.from('discount_campaigns').select('*').eq('is_active',true).order('sort_order')]);
 liveBanners=b.error?[]:(b.data||[]);liveDiscounts=d.error?[]:(d.data||[]);renderHomePromotions();
 if(promotionBoundaryTimer)clearTimeout(promotionBoundaryTimer);
 const now=Date.now(),boundaries=[...liveBanners,...liveDiscounts].flatMap(x=>[new Date(x.starts_at).getTime(),new Date(x.ends_at).getTime()]).filter(t=>Number.isFinite(t)&&t>now);
 if(boundaries.length)promotionBoundaryTimer=setTimeout(loadLivePromotions,Math.min(2147480000,Math.max(1000,Math.min(...boundaries)-now+1000)));
}
function renderHomePromotions(){
 const now=Date.now();
 const banners=liveBanners.filter(x=>new Date(x.starts_at).getTime()<=now&&new Date(x.ends_at).getTime()>now&&(!x.category_id||selectedCategory==='all'||x.category_id===selectedCategory));
 const section=$('homeBannerSection'),track=$('homeBannerTrack'),dots=$('homeBannerDots');
 if(section&&track){if(bannerRotationTimer)clearTimeout(bannerRotationTimer);bannerRotationTimer=null;currentBannerIndex=Math.min(currentBannerIndex,Math.max(0,banners.length-1));section.classList.toggle('hidden',!banners.length);
 track.innerHTML=banners.map((b,i)=>'<button type="button" class="home-banner-slide '+(i===currentBannerIndex?'active':'')+'" data-home-banner="'+safe(b.id)+'"><img src="'+safe(b.image_url)+'" alt="'+safe(b.title||'Promotion')+'"></button>').join('');
 dots.innerHTML=banners.length>1?banners.map((b,i)=>'<button type="button" class="home-banner-dot '+(i===currentBannerIndex?'active':'')+'" data-banner-dot="'+i+'"></button>').join(''):'';
 track.querySelectorAll('[data-home-banner]').forEach(x=>x.onclick=()=>openPromotionDestination(banners.find(b=>b.id===x.dataset.homeBanner)));
 dots.querySelectorAll('[data-banner-dot]').forEach(x=>x.onclick=()=>{currentBannerIndex=Number(x.dataset.bannerDot);renderHomePromotions();});
 if(banners.length>1)bannerRotationTimer=setTimeout(()=>{currentBannerIndex=(currentBannerIndex+1)%banners.length;renderHomePromotions();},Math.max(2,Number(banners[currentBannerIndex]?.duration_seconds)||5)*1000);}
 const ds=$('homeDiscountSection'),grid=$('homeDiscountGrid');
 const offers=liveDiscounts.filter(x=>new Date(x.starts_at).getTime()<=Date.now()&&new Date(x.ends_at).getTime()>Date.now()&&(x.scope_type==='store'||(x.scope_type==='category'&&(!x.scope_id||selectedCategory==='all'||x.scope_id===selectedCategory))||(x.scope_type==='shop'&&(selectedShopFilter==='all'||x.scope_id===selectedShopFilter))||(x.scope_type==='product'&&products.some(p=>p.id===x.scope_id))));
 if(ds&&grid){ds.classList.toggle('hidden',!offers.length);grid.innerHTML=offers.map(d=>'<button type="button" class="home-discount-card" data-home-discount="'+safe(d.id)+'"><span class="home-discount-tag">'+(d.discount_type==='percent'?safe(d.discount_value)+'% OFF':money(d.discount_value)+' OFF')+'</span><strong>'+safe(d.title)+'</strong><small>'+safe(d.description||'Limited-time offer')+'</small>'+(Number(d.min_order_amount)>0?'<small>Min. order '+money(d.min_order_amount)+'</small>':'')+'</button>').join('');grid.querySelectorAll('[data-home-discount]').forEach(x=>x.onclick=()=>openPromotionDestination(offers.find(d=>d.id===x.dataset.homeDiscount)));}
}
async function openPromotionDestination(item){
 if(!item)return;const type=item.link_type||'none',target=item.link_target||'';
 if(type==='external'&&/^https?:\/\//i.test(target)){window.open(target,'_blank','noopener,noreferrer');return;}
 if(type==='shop'){const s=shops.find(x=>x.id===target);if(!s)return;selectedShopFilter=s.id;selectedCategory='all';$('shopDetailName').textContent=s.name;$('shopDetailAddress').textContent=s.address||s.village||'Liliya Mota';$('shopDetailBanner').src=s.banner_url||'';$('shopDetailBanner').style.display=s.banner_url?'block':'none';renderProducts('shopProductGrid','shopProductCount','shopEmptyState');await switchView('shopdetail');return;}
 if(type==='product'){const p=products.find(x=>x.id===target);if(p){openProductDetails(p.id);await switchView('product');}return;}
 if(type==='category'){selectedCategory=target||'all';applyTheme();renderCategories();renderProducts();renderHomePromotions();await switchView('home');}
}
function fillPromotionTarget(prefix,selectedValue=null){
 const type=$(prefix+'LinkType')?.value,select=$(prefix+'LinkSelect'),urlField=$(prefix+'LinkTarget'),label=$(prefix+'DestinationLabel');
 if(!select||!urlField)return;
 const rows=type==='shop'?shops.map(x=>[x.id,x.name]):type==='product'?products.map(x=>[x.id,x.name]):type==='category'?categories.map(x=>[x.id,x.name]):[];
 const isExternal=type==='external',hasTarget=['shop','product','category','external'].includes(type);
 select.hidden=isExternal||!hasTarget;urlField.hidden=!isExternal;
 if(label)label.hidden=!hasTarget;
 if(label)label.textContent=type==='shop'?'Select which shop this banner opens':type==='product'?'Select which product this banner opens':type==='category'?'Select which category this banner opens':'Paste the full website URL';
 select.innerHTML='<option value="">'+(type==='shop'?'Choose a shop':type==='product'?'Choose a product':type==='category'?'Choose a category':'Select destination')+'</option>'+rows.map(([id,name])=>'<option value="'+safe(id)+'">'+safe(name)+'</option>').join('');
 select.value=selectedValue||'';
 if(!isExternal)urlField.value='';
}
function getPromotionTarget(prefix){
 const type=$(prefix+'LinkType')?.value;
 return type==='external'?$(prefix+'LinkTarget').value.trim():type==='none'?'':$(prefix+'LinkSelect').value;
}
function fillDiscountScopeTarget(){
 const type=$('discountScope').value,select=$('discountScopeTarget');let rows=[];
 if(type==='category')rows=categories.map(x=>[x.id,x.name]);if(type==='shop')rows=shops.map(x=>[x.id,x.name]);if(type==='product')rows=products.map(x=>[x.id,x.name]);
 select.innerHTML=type==='store'?'<option value="">Entire store</option>':'<option value="">Choose target</option>'+rows.map(([id,name])=>'<option value="'+safe(id)+'">'+safe(name)+'</option>').join('');
}
function previewBannerImage(){const file=$('bannerImageFile').files?.[0],img=$('bannerImagePreview');if(!file){img.classList.add('hidden');return;}if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024){$('bannerImageFile').value='';showNotice('Invalid image','Choose JPG, PNG or WebP up to 20 MB.');return;}img.src=URL.createObjectURL(file);img.classList.remove('hidden');}
async function compressPromotionImage(file){
 if(!file)return null;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw new Error('Choose JPG, PNG or WebP up to 20 MB.');
 if(!('createImageBitmap' in window))return file;
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  if(scale===1&&file.size<3*1024*1024)return file;
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.82));
  if(!blob)throw new Error('The browser could not prepare this banner image. Try another photo.');
  return new File([blob],'banner-'+Date.now()+'.webp',{type:'image/webp'});
 }catch(error){if(error?.message?.includes('could not prepare'))throw error;return file;}
 finally{bitmap?.close?.();}
}
async function uploadPromotionImage(file){
 if(!file)return null;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw new Error('Choose JPG, PNG or WebP up to 20 MB.');
 // Match the known-working product uploader: same bucket, root-level object path, original MIME type.
 const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
 const path='banner-'+Date.now()+'-'+crypto.randomUUID()+'.'+extension;
 let result;
 try{result=await db.storage.from('product-images').upload(path,file,{contentType:file.type,upsert:false});}
 catch(error){throw new Error('Storage request failed before Supabase received the banner. '+(error?.message||'Network error'));}
 if(result.error)throw new Error('Banner image upload failed: '+result.error.message);
 return db.storage.from('product-images').getPublicUrl(path).data.publicUrl;
}
let adminBannerRows=[],adminDiscountRows=[];
function openBannerEditor(id=null){
 if(!profile?.is_admin)return;const b=id?adminBannerRows.find(x=>x.id===id):null;$('bannerForm').reset();$('bannerId').value=b?.id||'';$('bannerDialogTitle').textContent=b?'Edit banner':'Add banner';$('bannerTitle').value=b?.title||'';$('bannerOrder').value=b?.sort_order||1;$('bannerDuration').value=b?.duration_seconds||5;$('bannerStarts').value=localDateInput(b?.starts_at||new Date());$('bannerEnds').value=localDateInput(b?.ends_at||new Date(Date.now()+86400000));$('bannerActive').checked=b?b.is_active!==false:true;$('bannerCategory').innerHTML='<option value="">All categories</option>'+categories.map(c=>'<option value="'+safe(c.id)+'">'+safe(c.name)+'</option>').join('');$('bannerCategory').value=b?.category_id||'';$('bannerLinkType').value=b?.link_type||'none';fillPromotionTarget('banner',b?.link_target||'');$('bannerLinkTarget').value=b?.link_type==='external'?(b?.link_target||''):'';$('bannerImagePreview').src=b?.image_url||'';$('bannerImagePreview').classList.toggle('hidden',!b?.image_url);$('bannerFormMessage').textContent='';if(!$('bannerDialog').open)$('bannerDialog').showModal();
}
async function saveBanner(e){
 e?.preventDefault?.();
 const btn=$('saveBannerButton'),message=$('bannerFormMessage');
 if(btn?.disabled)return;
 if(!profile?.is_admin){showNotice('Admin sign-in required','Your admin session is not active. Sign in again with the store admin account.');return;}
 btn.disabled=true;btn.textContent='Saving banner…';message.textContent='Saving banner. Please wait…';message.scrollIntoView({block:'nearest',behavior:'smooth'});
 try{
  const id=$('bannerId').value,old=id?adminBannerRows.find(x=>x.id===id):null;
  const file=$('bannerImageFile').files?.[0];
  if(!file&&!old?.image_url)throw new Error('Select a banner image from your gallery first.');
  const image=await uploadPromotionImage(file)||old.image_url;
  const schedule=promotionWindow($('bannerStarts').value,$('bannerEnds').value);
  const type=$('bannerLinkType').value,target=getPromotionTarget('banner');
  if(type!=='none'&&!target)throw new Error('Choose the destination for this banner.');
  if(type==='external'&&!/^https?:\/\//i.test(target))throw new Error('Enter a full https:// URL.');
  const payload={title:$('bannerTitle').value.trim(),image_url:image,category_id:$('bannerCategory').value||null,sort_order:Number($('bannerOrder').value),duration_seconds:Number($('bannerDuration').value),link_type:type,link_target:target||null,is_active:$('bannerActive').checked,...schedule};
  if(!payload.title)throw new Error('Enter a banner title.');
  const result=id?await db.from('promotional_banners').update(payload).eq('id',id):await db.from('promotional_banners').insert(payload);
  if(result.error)throw result.error;
  message.textContent='Banner saved successfully.';
  await loadAdminPromotions();await loadLivePromotions();
  closeDialog('bannerDialog');
  showNotice('Banner saved','Your banner has been saved and will appear during its scheduled time.');
 }catch(err){
  console.error('Banner save failed:',err);
  message.textContent=err?.message||'Could not save banner.';
  message.scrollIntoView({block:'nearest',behavior:'smooth'});
  showNotice('Banner not saved',message.textContent);
 }finally{btn.disabled=false;btn.textContent='Save banner';}
}
function openDiscountEditor(id=null){
 if(!profile?.is_admin)return;const d=id?adminDiscountRows.find(x=>x.id===id):null;$('discountForm').reset();$('discountId').value=d?.id||'';$('discountDialogTitle').textContent=d?'Edit discount':'Add discount';$('discountTitle').value=d?.title||'';$('discountDescription').value=d?.description||'';$('discountType').value=d?.discount_type||'percent';$('discountValue').value=d?.discount_value||'';$('discountScope').value=d?.scope_type||'store';fillDiscountScopeTarget();$('discountScopeTarget').value=d?.scope_id||'';$('discountMinOrder').value=d?.min_order_amount??0;$('discountMax').value=d?.max_discount_amount??'';$('discountOrder').value=d?.sort_order||1;$('discountStarts').value=localDateInput(d?.starts_at||new Date());$('discountEnds').value=localDateInput(d?.ends_at||new Date(Date.now()+86400000));$('discountLinkType').value=d?.link_type||'none';fillPromotionTarget('discount',d?.link_target||'');$('discountLinkTarget').value=d?.link_type==='external'?(d?.link_target||''):'';$('discountActive').checked=d?d.is_active!==false:true;$('discountFormMessage').textContent='';if(!$('discountDialog').open)$('discountDialog').showModal();
}
async function saveDiscount(e){
 e.preventDefault();const btn=$('saveDiscountButton');btn.disabled=true;btn.textContent='Saving…';
 try{const id=$('discountId').value,window=promotionWindow($('discountStarts').value,$('discountEnds').value),type=$('discountLinkType').value,target=getPromotionTarget('discount'),scope=$('discountScope').value,scopeId=$('discountScopeTarget').value;if(type!=='none'&&!target)throw new Error('Choose a destination.');if(type==='external'&&!/^https?:\/\//i.test(target))throw new Error('Enter a full https:// URL.');if(scope!=='store'&&!scopeId)throw new Error('Choose the category, shop or product.');
 const max=$('discountMax').value,payload={title:$('discountTitle').value.trim(),description:$('discountDescription').value.trim(),discount_type:$('discountType').value,discount_value:Number($('discountValue').value),scope_type:scope,scope_id:scopeId||null,min_order_amount:Number($('discountMinOrder').value||0),max_discount_amount:max===''?null:Number(max),sort_order:Number($('discountOrder').value),link_type:type,link_target:target||null,is_active:$('discountActive').checked,...window};if(!payload.title||payload.discount_value<=0)throw new Error('Enter a title and discount greater than zero.');if(payload.discount_type==='percent'&&payload.discount_value>100)throw new Error('Percentage discount cannot exceed 100%.');
 const r=id?await db.from('discount_campaigns').update(payload).eq('id',id):await db.from('discount_campaigns').insert(payload);if(r.error)throw r.error;closeDialog('discountDialog');await loadAdminPromotions();await loadLivePromotions();
 }catch(err){$('discountFormMessage').textContent=err.message||'Could not save discount.';}finally{btn.disabled=false;btn.textContent='Save discount';}
}
async function loadStoreSettings(){const {data,error}=await db.from('store_settings').select('*').eq('id',true).maybeSingle();if(error){console.warn(error);return;}if(data)storeSettings=data;const set=(id,v)=>{if($(id))$(id).value=v||'';};set('storeCompanyName',storeSettings.company_name);set('storeContactPhone',storeSettings.contact_phone);set('storeContactEmail',storeSettings.contact_email);set('storeBusinessAddress',storeSettings.business_address);renderPublicContact();}
function renderPublicContact(){const el=$('publicContactInfo');if(!el)return;el.innerHTML='<strong>'+safe(storeSettings.company_name||'Liliya Mart')+'</strong><br>'+safe(storeSettings.business_address||'Liliya Mota, Amreli, Gujarat, India')+(storeSettings.contact_phone?'<br>Phone: <a href="tel:'+safe(storeSettings.contact_phone)+'">'+safe(storeSettings.contact_phone)+'</a>':'')+(storeSettings.contact_email?'<br>Email: <a href="mailto:'+safe(storeSettings.contact_email)+'">'+safe(storeSettings.contact_email)+'</a>':'')+(!storeSettings.contact_phone&&!storeSettings.contact_email?'<br><small>Contact phone/email will be added by the store admin.</small>':'');}
async function saveStoreSettings(){if(!profile?.is_admin)return;const payload={company_name:$('storeCompanyName').value.trim()||'Liliya Mart',contact_phone:$('storeContactPhone').value.trim(),contact_email:$('storeContactEmail').value.trim(),business_address:$('storeBusinessAddress').value.trim()||'Liliya Mota, Amreli, Gujarat, India',updated_at:new Date().toISOString()};const {error}=await db.from('store_settings').upsert({id:true,...payload});if(error){showNotice('Could not save contact details',error.message);return;}storeSettings={...storeSettings,...payload};renderPublicContact();showNotice('Saved','Customer Account contact details have been updated.');}
async function loadAdminPromotions(){
 if(!profile?.is_admin)return;const [b,d]=await Promise.all([db.from('promotional_banners').select('*').order('sort_order'),db.from('discount_campaigns').select('*').order('sort_order')]);const bh=$('adminBannerList'),dh=$('adminDiscountList');
 if(b.error)bh.textContent=b.error.message;else{adminBannerRows=b.data||[];bh.innerHTML=adminBannerRows.map(x=>'<div class="admin-row promo-admin-row"><div class="promo-admin-info"><img src="'+safe(x.image_url)+'" alt=""><div><strong>#'+x.sort_order+' '+safe(x.title||'Banner')+'</strong><small>'+safe(x.duration_seconds)+' sec • '+safe(new Date(x.starts_at).toLocaleString())+' → '+safe(new Date(x.ends_at).toLocaleString())+' • '+(x.is_active?'Active':'Paused')+'</small></div></div><div class="admin-actions"><button data-edit-banner="'+safe(x.id)+'">Edit</button><button data-toggle-banner="'+safe(x.id)+'">'+(x.is_active?'Pause':'Activate')+'</button><button data-delete-banner="'+safe(x.id)+'">Delete</button></div></div>').join('')||'<p>No banners added. The banner area stays hidden for customers.</p>';}
 if(d.error)dh.textContent=d.error.message;else{adminDiscountRows=d.data||[];dh.innerHTML=adminDiscountRows.map(x=>'<div class="admin-row"><div><strong>#'+x.sort_order+' '+safe(x.title)+'</strong><small>'+(x.discount_type==='percent'?safe(x.discount_value)+'%':money(x.discount_value))+' • '+safe(x.scope_type)+' • '+safe(new Date(x.starts_at).toLocaleString())+' → '+safe(new Date(x.ends_at).toLocaleString())+' • '+(x.is_active?'Active':'Paused')+'</small></div><div class="admin-actions"><button data-edit-discount="'+safe(x.id)+'">Edit</button><button data-toggle-discount="'+safe(x.id)+'">'+(x.is_active?'Pause':'Activate')+'</button><button data-delete-discount="'+safe(x.id)+'">Delete</button></div></div>').join('')||'<p>No discounts added. The discount section stays hidden for customers.</p>';}
 document.querySelectorAll('[data-edit-banner]').forEach(x=>x.onclick=()=>openBannerEditor(x.dataset.editBanner));document.querySelectorAll('[data-edit-discount]').forEach(x=>x.onclick=()=>openDiscountEditor(x.dataset.editDiscount));
 document.querySelectorAll('[data-toggle-banner]').forEach(x=>x.onclick=async()=>{const row=adminBannerRows.find(y=>y.id===x.dataset.toggleBanner);if(!row)return;const z=await db.from('promotional_banners').update({is_active:!row.is_active}).eq('id',row.id);if(z.error){showNotice('Update failed',z.error.message);return;}await loadAdminPromotions();await loadLivePromotions();});
 document.querySelectorAll('[data-toggle-discount]').forEach(x=>x.onclick=async()=>{const row=adminDiscountRows.find(y=>y.id===x.dataset.toggleDiscount);if(!row)return;const z=await db.from('discount_campaigns').update({is_active:!row.is_active}).eq('id',row.id);if(z.error){showNotice('Update failed',z.error.message);return;}await loadAdminPromotions();await loadLivePromotions();});
 document.querySelectorAll('[data-delete-banner]').forEach(x=>x.onclick=async()=>{if(!confirm('Delete this banner?'))return;const z=await db.from('promotional_banners').delete().eq('id',x.dataset.deleteBanner);if(z.error){showNotice('Delete failed',z.error.message);return;}await loadAdminPromotions();await loadLivePromotions();});
 document.querySelectorAll('[data-delete-discount]').forEach(x=>x.onclick=async()=>{if(!confirm('Delete this discount?'))return;const z=await db.from('discount_campaigns').delete().eq('id',x.dataset.deleteDiscount);if(z.error){showNotice('Delete failed',z.error.message);return;}await loadAdminPromotions();await loadLivePromotions();});
}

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
      renderProducts('topBuyingGrid','topBuyingCount','topBuyingEmpty');
      renderHomePromotions();
      resizeActiveView();
    };
  });
}

// ==========================================
// PRODUCTS
// ==========================================

function productImageList(value){
 if(!value)return [];
 if(Array.isArray(value))return value.filter(Boolean).slice(0,5);
 const raw=String(value).trim();
 if(!raw)return [];
 try{const parsed=JSON.parse(raw);if(Array.isArray(parsed))return parsed.filter(Boolean).slice(0,5);}catch{}
 return [raw];
}
function localizedUnit(unit) {
  if (language !== 'gu') return unit || '1 piece';
  return String(unit || '1 piece')
    .replace(/kilograms?/gi, 'કિલો').replace(/\bkg\b/gi, 'કિલો')
    .replace(/\bml\b/gi, 'મિ.લી.').replace(/\bl\b/gi, 'લિટર')
    .replace(/\bgrams?\b/gi, 'ગ્રામ').replace(/\bg\b/gi, 'ગ્રામ')
    .replace(/\bpieces?\b/gi, 'નંગ').replace(/\bpack of\b/gi, 'પેકેટ')
    .replace(/\bpack\b/gi, 'પેકેટ').replace(/\bbar\b/gi, 'બાર')
    .replace(/\bbunch\b/gi, 'ઝૂડો').replace(/\bdozen\b/gi, 'ડઝન')
    .replace(/\bsachet\b/gi, 'સેચેટ');
}
function localizedCategory(product) {
  const category = categories.find(c => c.id === product?.category_id) ||
    categories.find(c => c.name?.toLowerCase() === product?.category?.toLowerCase());
  if (language === 'gu') return category?.name_gu || category?.name || 'વસ્તુ';
  return category?.name || product?.category || 'Product';
}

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

function campaignMatchesProduct(campaign,p){
 return campaign.scope_type==='store'||(campaign.scope_type==='category'&&p.category_id===campaign.scope_id)||(campaign.scope_type==='shop'&&p.shop_id===campaign.scope_id)||(campaign.scope_type==='product'&&p.id===campaign.scope_id);
}
function activeProductCampaign(p){
 const now=Date.now(),base=baseCartSubtotal();
 return [...(liveDiscounts||[])].sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).find(c=>c.is_active&&new Date(c.starts_at).getTime()<=now&&new Date(c.ends_at).getTime()>now&&campaignMatchesProduct(c,p)&&base>=Number(c.min_order_amount||0))||null;
}
function productOfferView(p){
 const campaign=activeProductCampaign(p);if(!campaign)return null;
 const original=Number(p.price||0);let discounted=null;
 if(campaign.discount_type==='percent'&&campaign.max_discount_amount==null)discounted=Math.max(0,original*(1-Number(campaign.discount_value)/100));
 else if(campaign.scope_type==='product'&&campaign.discount_type==='fixed')discounted=Math.max(0,original-Math.min(original,Number(campaign.discount_value||0)));
 else if(cart.some(x=>x.id===p.id))discounted=discountedUnitPrice(cart.find(x=>x.id===p.id));
 const label=campaign.discount_type==='percent'?Number(campaign.discount_value)+'% OFF':money(campaign.discount_value)+' OFF';
 return{campaign,original,discounted:discounted==null?null:Math.round(discounted*100)/100,label};
}
function productPriceMarkup(p,detail=false){
 if(isVegetableProduct(p))return vegPriceSummary(p);
 if(customBuilders[p?.id])return '<span class="product-price">Choose options</span>';
 const offer=productOfferView(p);if(!offer)return '<span class="product-price">'+money(p.price)+'</span>';
 if(offer.discounted==null)return '<span class="product-offer-note">'+safe(offer.label)+' on eligible order</span>';
 const saving=Math.max(0,offer.original-offer.discounted),percent=offer.original?Math.round(saving/offer.original*100):0;
 if(saving<=0)return '<span class="product-price">'+money(p.price)+'</span>';
 return '<span class="product-offer-price"><strong>'+money(offer.discounted)+'</strong><del>'+money(offer.original)+'</del><em>'+percent+'% OFF</em></span>';
}
function renderProducts(gridId='productGrid', countId='productCount', emptyId='emptyState'){
 if(gridId==='productGrid'){const isAllCategory=selectedCategory==='all';const activeCat=categories.find(x=>x.id===selectedCategory),isVegCategory=!!activeCat&&/vegetable|શાકભાજી|ભાજી/i.test([activeCat.name,activeCat.name_gu].join(' '));const localSection=$('homeLocalShopsSection'),vegHero=$('vegCategoryHero'),welcome=$('homeWelcome'),benefits=$('homeBenefitsStrip'),topSection=$('homeTopBuyingSection'),home=$('home');if(localSection)localSection.classList.toggle('hidden',!isAllCategory);if(vegHero)vegHero.classList.toggle('hidden',!isVegCategory);if(welcome)welcome.classList.toggle('hidden',isVegCategory);if(benefits)benefits.classList.toggle('hidden',!isVegCategory);if(topSection)topSection.classList.toggle('veg-top-compact',isVegCategory);if(home)home.classList.toggle('veg-category-view',isVegCategory);}
 const isShopGrid=gridId==='shopProductGrid';
 const query=isShopGrid?($('shopProductSearch')?.value||'').trim().toLowerCase():$('searchInput').value.trim().toLowerCase(),category=categories.find(c=>c.id===selectedCategory),shopCategory=categories.find(c=>c.id===selectedShopCategory);
 let list=products.filter(p=>(isShopGrid?(selectedShopCategory==='all'||p.category_id===selectedShopCategory||p.category===shopCategory?.name):(selectedCategory==='all'||p.category_id===selectedCategory||p.category===category?.name))&&(selectedShopFilter==='all'||p.shop_id===selectedShopFilter)&&productMatches(p,query)).filter(p=>p.active!==false).filter(p=>!isVegetableProduct(p)||vegetableShopOpen());
 if(gridId==='productGrid'){
  if(productSort==='price-low')list.sort((a,b)=>Number(a.price||0)-Number(b.price||0));
  else if(productSort==='price-high')list.sort((a,b)=>Number(b.price||0)-Number(a.price||0));
  else if(productSort==='newest')list.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
  else {const rank=new Map(topSellingIds.map((id,i)=>[id,i]));list.sort((a,b)=>(rank.get(a.id)??9999)-(rank.get(b.id)??9999));}
 }
 if(gridId==='topBuyingGrid'){const section=$('homeTopBuyingSection');if(selectedCategory!=='all'){list=[];if(section)section.classList.add('hidden');}else{const rank=new Map(topSellingIds.map((id,i)=>[id,i]));list=list.filter(p=>p.active!==false&&p.is_available!==false).sort((a,b)=>{const ao=Number(a.top_buying_order||9999),bo=Number(b.top_buying_order||9999);return ao!==bo?ao-bo:(rank.get(a.id)??9999)-(rank.get(b.id)??9999);}).slice(0,8);if(section)section.classList.toggle('hidden',!list.length);}}
 $(countId).textContent=language==='gu'?`${list.length} વસ્તુઓ`:`${list.length} items`;
 $(gridId).innerHTML=list.map(p=>{const firstImage=productImageList(p.image_url)[0];const image=firstImage?`<img src="${safe(firstImage)}" alt="${safe(p.name)}" loading="lazy" onerror="this.remove()">`:emojiFor(p.category);
 return `<article class="product-card ${isVegetableProduct(p)?'vegetable-product-card':''}" data-product-card="${safe(p.id)}" tabindex="0" role="button">${isShopGrid?'<button class="shop-favourite-button" type="button" aria-label="Add to favourites" data-shop-favourite="'+safe(p.id)+'">♡</button>':''}<div class="product-visual">${image}${gridId==='topBuyingGrid'&&isVegetableProduct(p)?vegDiscountBadge(p):''}</div><h3>${safe(language==='gu'?p.name_gu||p.name:p.name)}</h3><div class="product-unit">${safe(localizedUnit(p.unit))}</div><div class="product-bottom"><div class="product-card-pricing">${productPriceMarkup(p)}${gridId!=='topBuyingGrid'&&isVegetableProduct(p)?vegDiscountBadge(p):''}</div><button class="add-button" data-add="${safe(p.id)}" type="button">${language==='gu'?'ઉમેરો':'🛒 Add'}</button></div></article>`;}).join('');
 $(emptyId).classList.toggle('hidden',list.length>0);
 if(!list.length&&products.some(isVegetableProduct)&&!vegetableShopOpen()&&(selectedCategory!=='all'||isShopGrid))$(emptyId).textContent=language==='gu'?'શાકભાજીની દુકાન સવારે 9 થી રાત્રે 8 વાગ્યા સુધી ખુલ્લી છે.':'Vegetable shop is closed. Opens at 9:00 AM.';
 document.querySelectorAll('[data-product-card]').forEach(card=>{card.addEventListener('click',e=>{if(!e.target.closest('button'))openProductDetails(card.dataset.productCard);});card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openProductDetails(card.dataset.productCard);}});});
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();openProductDetails(b.dataset.add);});
}

function isWeightProduct(p){return /(^|[^a-z])kg([^a-z]|$)|kilogram/i.test(String(p?.unit||''));}
function isLiquidProduct(p){return /(^|[^a-z])ltr|litre|liter/i.test(String(p?.unit||''));}
function isFixedPackProduct(p){return /^\s*[0-9]+(?:\.[0-9]+)?\s*(?:g|gm|gram|grams|ml|millilitre|milliliter)\s*$/i.test(String(p?.unit||''));}
function togglePackSizeField(){const unit=$('pUnit')?.value,wrap=$('pPackSizeWrap');if(!wrap)return;const fixed=unit==='g'||unit==='ml';wrap.classList.toggle('hidden',!fixed);$('pPackSize').required=fixed;}
function productUnitValue(){const unit=$('pUnit').value;if(unit==='g'||unit==='ml'){const size=Number($('pPackSize').value);if(!Number.isFinite(size)||size<=0)throw new Error('Enter the fixed package size in grams or ml.');return String(size)+' '+unit;}return unit||'1 piece';}
function quantityStep(p){return isVegetableProduct(p)?0.05:(isWeightProduct(p)||isLiquidProduct(p)?0.25:1);}
function formatQuantity(p,q){if(isWeightProduct(p)||isLiquidProduct(p)){const small=Math.round(q*1000),base=isWeightProduct(p)?'kg':'Ltr',unit=isWeightProduct(p)?'g':'ml';return small>=1000?(small/1000).toLocaleString('en-IN')+' '+base:small+' '+unit;}return String(q)+' × '+String(p?.unit||'piece');}
let selectedDetailProduct=null,selectedDetailQuantity=1,detailGalleryIndex=0;
function renderDetailGallery(){
 const images=productImageList(selectedDetailProduct?.image_url);
 $('detailGallery').innerHTML=images.length?images.map((url,i)=>`<div class="detail-gallery-slide"><img src="${safe(url)}" alt="${safe(selectedDetailProduct.name)} photo ${i+1}" loading="${i===0?'eager':'lazy'}"></div>`).join(''):`<div class="detail-gallery-empty">${safe(emojiFor(selectedDetailProduct?.category))}</div>`;
 $('detailGalleryDots').innerHTML=images.length>1?images.map((url,i)=>`<button type="button" class="gallery-thumb ${i===0?'active':''}" data-gallery-dot="${i}" aria-label="Show photo ${i+1}"><img src="${safe(url)}" alt="" loading="lazy"></button>`).join(''):'';
 document.querySelectorAll('[data-gallery-dot]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.galleryDot);$('detailGallery').children[i]?.scrollIntoView({behavior:'smooth',block:'nearest',inline:'start'});});
 $('detailPhotoCount').textContent=images.length>1?`1 / ${images.length}`:'';
 $('detailGallery').onscroll=()=>{const w=$('detailGallery').clientWidth;detailGalleryIndex=w?Math.round($('detailGallery').scrollLeft/w):0;$('detailPhotoCount').textContent=images.length>1?`${detailGalleryIndex+1} / ${images.length}`:'';document.querySelectorAll('[data-gallery-dot]').forEach((b,i)=>b.classList.toggle('active',i===detailGalleryIndex));};
}
function builderConfigFor(p){return customBuilders[p?.id]||null;}
function builderSelectionValues(){return Array.from(document.querySelectorAll('[data-builder-group]')).map(el=>el.value);}
function matchingBuilderCombination(p,values){const cfg=builderConfigFor(p);return (cfg?.combinations||[]).find(c=>Array.isArray(c.values)&&c.values.length===values.length&&c.values.every((v,i)=>String(v)===String(values[i])))||null;}
function renderCustomBuilder(p){const host=$('detailCustomBuilder'),cfg=builderConfigFor(p);if(!host)return;host.innerHTML='';host.classList.toggle('hidden',!cfg||!cfg.option_groups?.length);if(!cfg)return;host.innerHTML='<h3>Customize your order</h3>'+cfg.option_groups.map((g,i)=>'<label class="field-label">'+safe(g.name)+'</label><select data-builder-group="'+i+'">'+(g.options||[]).map(o=>'<option value="'+safe(o)+'">'+safe(o)+'</option>').join('')+'</select>').join('')+'<p class="builder-price-note" id="builderPriceNote">Choose your combination to see its price.</p>';host.querySelectorAll('[data-builder-group]').forEach(el=>el.addEventListener('change',updateDetailTotal));updateDetailTotal();}
function openProductDetails(id){
 const p=products.find(x=>x.id===id);if(!p)return;if(isVegetableProduct(p)&&!vegetableShopOpen()){showNotice('Vegetable shop closed','Vegetable orders are available from 9:00 AM to 8:00 PM.');return;}if(isVegetableProduct(p)&&!vegOptions(p).length){showNotice('Price not updated','The shop has not entered today\'s quantity prices yet.');return;}selectedDetailProduct=p;selectedVegOption=isVegetableProduct(p)?vegOptions(p)[0]:null;selectedDetailQuantity=isVegetableProduct(p)?Math.max(0.05,(Number(vegOptions(p).find(x=>Number(x.grams)===500)?.grams||vegOptions(p)[0].grams))/1000):((isWeightProduct(p)||isLiquidProduct(p))?0.25:1);detailGalleryIndex=0;
 renderDetailGallery();
 $('detailName').textContent=language==='gu'?p.name_gu||p.name:p.name;$('detailCategory').textContent=localizedCategory(p);
 $('detailDescription').textContent=language==='gu'?(p.description==='Starter catalogue item. Price can be edited by store admin.'?'સ્થાનિક દુકાનમાંથી ઉપલબ્ધતા મુજબ આપવામાં આવશે.':(p.description||'ઓર્ડર મળ્યા પછી સ્થાનિક દુકાનમાંથી વસ્તુ મેળવવામાં આવશે.')):(p.description||'Quality product sourced from local shops after your order.');
 $('detailPrice').innerHTML=productPriceMarkup(p,true);$('detailUnit').textContent=isVegetableProduct(p)?(language==='gu'?'આજના ભાવ':'Today\'s quantity prices'):isFixedPackProduct(p)?(language==='gu'?'પ્રતિ પેકેટ ('+localizedUnit(p.unit)+')':'per pack ('+localizedUnit(p.unit)+')'):(language==='gu'?'પ્રતિ '+localizedUnit(p.unit):'per '+(p.unit||'unit'));
 $('detailQuantityValue').textContent=formatQuantity(p,selectedDetailQuantity);
 $('detailVegOptionSelect').classList.add('hidden');$('detailVegOptionSelect').innerHTML='';
 $('detailQuantityUnit').classList.toggle('hidden',isVegetableProduct(p)||!(isWeightProduct(p)||isLiquidProduct(p)));$('detailQuantityMinus').parentElement.classList.toggle('hidden',false);$('detailQuantityUnit').innerHTML=isWeightProduct(p)?'<option value="base">kg</option><option value="small">grams (g)</option>':isLiquidProduct(p)?'<option value="base">Ltr</option><option value="small">ml</option>':'<option value="base">piece</option>';$('detailQuantityUnit').value='base';$('detailQuantityUnit').onchange=updateDetailTotal;
 $('detailQuantityMinus').onclick=()=>{const step=isVegetableProduct(p)?0.05:((isWeightProduct(p)||isLiquidProduct(p))&&$('detailQuantityUnit').value==='small'?0.1:quantityStep(p));selectedDetailQuantity=Math.max(step,Number((selectedDetailQuantity-step).toFixed(3)));updateDetailTotal();};
 $('detailQuantityPlus').onclick=()=>{const step=isVegetableProduct(p)?0.05:((isWeightProduct(p)||isLiquidProduct(p))&&$('detailQuantityUnit').value==='small'?0.1:quantityStep(p));selectedDetailQuantity=Number((selectedDetailQuantity+step).toFixed(3));updateDetailTotal();};
 renderCustomBuilder(p);updateDetailTotal();renderSimilarProducts(p);switchView('product');
}
function updateDetailTotal(){if(selectedDetailProduct){const cfg=builderConfigFor(selectedDetailProduct),values=cfg?builderSelectionValues():[],combo=cfg?matchingBuilderCombination(selectedDetailProduct,values):null,offer=productOfferView(selectedDetailProduct),vegQuote=isVegetableProduct(selectedDetailProduct)?vegPriceQuote(selectedDetailProduct,Math.round(selectedDetailQuantity*1000)):null,unit=cfg?(combo?Number(combo.price):null):(offer?.discounted??Number(selectedDetailProduct.price||0));$('detailTotal').textContent=isVegetableProduct(selectedDetailProduct)?(vegQuote?money(vegQuote.total):'Price unavailable'):(unit==null?'Price unavailable':money(unit*selectedDetailQuantity));const note=$('builderPriceNote');if(note)note.textContent=combo?'Final price: '+money(combo.price):'This combination has no price yet. Please choose another combination.';$('detailAddButton').disabled=!!cfg&&!combo;$('detailQuantityValue').textContent=isVegetableProduct(selectedDetailProduct)?vegLabel(Math.round(selectedDetailQuantity*1000)):((isWeightProduct(selectedDetailProduct)||isLiquidProduct(selectedDetailProduct))&&$('detailQuantityUnit').value==='small'?Math.round(selectedDetailQuantity*1000)+' '+(isWeightProduct(selectedDetailProduct)?'g':'ml'):formatQuantity(selectedDetailProduct,selectedDetailQuantity));}}
function renderSimilarProducts(p){const ids=Array.isArray(p?.similar_product_ids)?p.similar_product_ids:[];const rows=ids.map(id=>products.find(x=>x.id===id)).filter(x=>x&&x.id!==p.id&&x.active!==false&&x.is_available!==false);const section=$('similarProductsSection'),grid=$('similarProductsGrid');if(!section||!grid)return;section.classList.toggle('hidden',!rows.length);grid.innerHTML=rows.map(x=>{const image=productImageList(x.image_url)[0];return '<article class="product-card" data-similar-card="'+safe(x.id)+'"><div class="product-visual">'+(image?'<img src="'+safe(image)+'" alt="'+safe(x.name)+'">':emojiFor(x.category))+'</div><h3>'+safe(language==='gu'?x.name_gu||x.name:x.name)+'</h3><div class="product-unit">'+safe(localizedUnit(x.unit))+'</div><div class="product-bottom"><div class="product-card-pricing">'+productPriceMarkup(x)+'</div><button class="add-button" type="button" data-similar-add="'+safe(x.id)+'">🛒 Add</button></div></article>';}).join('');grid.querySelectorAll('[data-similar-card]').forEach(c=>c.onclick=e=>{if(!e.target.closest('button'))openProductDetails(c.dataset.similarCard);});grid.querySelectorAll('[data-similar-add]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(customBuilders[b.dataset.similarAdd])openProductDetails(b.dataset.similarAdd);else addToCart(b.dataset.similarAdd,1);});}
function addToCart(id,quantity=1,customization=null,customPrice=null){
 const p=products.find(x=>x.id===id);if(!p)return;if(isVegetableProduct(p)){if(!vegetableShopOpen()){showNotice('Vegetable shop closed','Vegetable ordering is open from 9:00 AM to 8:00 PM.');return;}if(!dailyVegPrices[p.id]||dailyVegPrices[p.id].is_available===false||customPrice==null){showNotice('Vegetable unavailable','Choose an available quantity and price.');return;}}const key=customization?JSON.stringify(customization):'null',item=cart.find(x=>x.id===id&&JSON.stringify(x.customization||null)===key&&Number(x.customPrice??-1)===Number(customPrice??-1));
 if(!item)cart.push({id,quantity,customization,customPrice});else item.quantity=Number((item.quantity+quantity).toFixed(3));
 renderCart();const totalItems=cart.reduce((sum,item)=>sum+Number(item.quantity||0),0);const toast=$('cartToast');toast.textContent='🛒 '+(Number.isInteger(totalItems)?totalItems:totalItems.toFixed(2));toast.classList.add('visible');
 clearTimeout(window.__cartToastTimer);window.__cartToastTimer=setTimeout(()=>toast.classList.remove('visible'),2200);
}
function changeQty(index,direction){const item=cart[Number(index)],p=products.find(x=>x.id===item?.id);if(!item||!p)return;item.quantity=Math.max(isVegetableProduct(p)?0.05:0,Number((item.quantity+direction*quantityStep(p)).toFixed(3)));if(isVegetableProduct(p)){const q=vegPriceQuote(p,Math.round(item.quantity*1000));if(q)item.customPrice=q.unitPricePerKg;}cart=cart.filter(x=>x.quantity>0.0001);renderCart();}
function baseCartSubtotal(){return cart.reduce((sum,item)=>{const p=products.find(x=>x.id===item.id);return sum+Number(item.customPrice??p?.price??0)*item.quantity;},0);}
function cartDiscountData(){
 const base=baseCartSubtotal(),now=Date.now();
 for(const campaign of [...liveDiscounts].sort((a,b)=>Number(a.sort_order)-Number(b.sort_order))){
  if(new Date(campaign.starts_at).getTime()>now||new Date(campaign.ends_at).getTime()<=now||!campaign.is_active||base<Number(campaign.min_order_amount||0))continue;
  const eligible=cart.map((item,index)=>{const p=products.find(x=>x.id===item.id);if(!p)return null;const match=campaign.scope_type==='store'||(campaign.scope_type==='category'&&p.category_id===campaign.scope_id)||(campaign.scope_type==='shop'&&p.shop_id===campaign.scope_id)||(campaign.scope_type==='product'&&p.id===campaign.scope_id);return match?{item,p,index,line:Number(item.customPrice??p.price??0)*Number(item.quantity||0)}:null;}).filter(Boolean);
  const eligibleTotal=eligible.reduce((s,x)=>s+x.line,0);if(!eligibleTotal)continue;
  let discount=campaign.discount_type==='percent'?eligibleTotal*Number(campaign.discount_value)/100:Number(campaign.discount_value);
  if(campaign.max_discount_amount!=null)discount=Math.min(discount,Number(campaign.max_discount_amount));
  discount=Math.min(eligibleTotal,Math.max(0,discount));if(discount<=0)continue;
  const allocations={};eligible.forEach(x=>{allocations[x.index]=discount*(x.line/eligibleTotal);});
  return{campaign,discount,allocations};
 }
 return{campaign:null,discount:0,allocations:{}};
}
function cartSubtotal(){return Math.max(0,baseCartSubtotal()-cartDiscountData().discount);}
function discountedUnitPrice(item){const p=products.find(x=>x.id===item.id);if(!p)return 0;const base=Number(item.customPrice??p.price??0),data=cartDiscountData(),index=item.cartIndex??cart.indexOf(item),line=base*Number(item.quantity||0),share=Number(data.allocations[index]||0);return Number(item.quantity)?Math.max(0,(line-share)/Number(item.quantity)):base;}

function requestedCartTotal(){return requestedCart.reduce((s,x)=>s+Number(x.unit_price||0)*Number(x.quantity||1),0);}
function cartTotal() { return cartSubtotal()+requestedCartTotal()+deliveryFee; }
function cartWeightKg(){return cart.reduce((sum,item)=>{const p=products.find(x=>x.id===item.id),unit=String(p?.unit||'');if(isWeightProduct(p))return sum+Number(item.quantity||0);const fixed=unit.match(/^\s*([0-9]+(?:\.[0-9]+)?)\s*g\s*$/i);return sum+(fixed?Number(fixed[1])*Number(item.quantity||0)/1000:0);},0);}

function renderDeliveryTotals() {
  const subtotal = cartSubtotal()+requestedCartTotal();
  const promo=cartDiscountData();
  if ($('cartTotal')) $('cartTotal').textContent = money(subtotal);
  if ($('checkoutSubtotal')) $('checkoutSubtotal').textContent = money(subtotal);
  if ($('cartDiscountRow')) $('cartDiscountRow').classList.toggle('hidden',promo.discount<=0);
  if ($('checkoutDiscountRow')) $('checkoutDiscountRow').classList.toggle('hidden',promo.discount<=0);
  if ($('cartDiscount')) $('cartDiscount').textContent = '−'+money(promo.discount);
  if ($('checkoutDiscount')) $('checkoutDiscount').textContent = '−'+money(promo.discount);
  if ($('deliveryFee')) $('deliveryFee').textContent =
    deliveryQuoteReady ? money(deliveryFee) : 'Choose location';
  if ($('checkoutTotal')) $('checkoutTotal').textContent =
    deliveryQuoteReady ? money(cartTotal()) : 'Choose location';
}

async function calculateDelivery() {
  if (deliveryQuoteBusy) return;
  const village = $('deliveryVillage')?.value.trim() || '';
  const address = $('deliveryAddress')?.value.trim() || '';
  if (!village || (!address && !selectedDeliveryCoords)) {
    deliveryDistanceKm = 0;
    deliveryFee = 0;
    deliveryQuoteReady = false;
    $('deliveryQuoteStatus').textContent = 'Enter your house/street address or choose your exact delivery point on the map.';
    renderDeliveryTotals();
    return;
  }

  deliveryQuoteBusy = true;
  deliveryQuoteReady = false;
  if ($('deliveryQuoteStatus')) $('deliveryQuoteStatus').textContent = 'Calculating road distance...';
  renderDeliveryTotals();

  try {
    if (/^liliya\s*mota$/i.test(village) || /liliya\s*mota/i.test(address)) {
      deliveryDistanceKm = 0;
      const weight=cartWeightKg();deliveryFee=weight>=50?100:weight>20?50:20;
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
        ? 'Within Liliya Mota: '+(cartWeightKg()>=50?'₹100 delivery (50 kg or more)':cartWeightKg()>20?'₹50 delivery (above 20 kg)':'₹20 delivery (up to 20 kg)')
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
 const count=cart.reduce((s,x)=>s+Number(x.quantity||0),0)+requestedCart.reduce((s,x)=>s+Number(x.quantity||1),0);
 const headerBadge=$('headerCartCount');if(headerBadge){headerBadge.textContent=String(count);headerBadge.classList.toggle('hidden',!count);}
 const label=String(Number.isInteger(count)?count:count.toFixed(2));$('cartCount').textContent=label;$('navCartCount').textContent=label;$('navCartCount').classList.toggle('hidden',count<=0);
 $('cartTotal').textContent=money(cartSubtotal()+requestedCartTotal());renderDeliveryTotals();
 if(!cart.length&&!requestedCart.length){$('cartItems').innerHTML='<p class="cart-empty">Your cart is empty.</p>';renderMyProductRequests();return;}
 const normal=cart.map((item,index)=>{const p=products.find(x=>x.id===item.id),img=p?.image_url?'<img class="cart-product-image" src="'+safe(p.image_url)+'" alt="'+safe(p.name)+'">':'<span class="cart-product-image cart-product-placeholder">🛍️</span>',unit=discountedUnitPrice(item),custom=item.customization?Object.entries(item.customization).map(([k,v])=>k+': '+v).join(' • '):'';return '<div class="cart-row">'+img+'<div class="cart-row-name"><strong>'+safe(p?.name||'Product')+'</strong><small>'+(custom?safe(custom)+' • ':'')+money(unit)+' × '+safe(formatQuantity(p,item.quantity))+'</small><strong class="cart-line-total">'+money(unit*item.quantity)+'</strong></div><div class="quantity-controls"><button data-minus="'+index+'">−</button><strong>'+safe(formatQuantity(p,item.quantity))+'</strong><button data-plus="'+index+'">+</button><button class="cart-remove-button" data-remove="'+index+'">×</button></div></div>';}).join('');
 const extras=requestedCart.map(x=>'<div class="cart-row requested-cart-row"><span class="cart-product-image cart-product-placeholder">🧺</span><div class="cart-row-name"><strong>'+safe(x.product_name)+'</strong><small>Requested item · '+money(x.unit_price)+' × '+x.quantity+'</small><strong class="cart-line-total">'+money(x.unit_price*x.quantity)+'</strong></div><div class="quantity-controls"><button class="cart-remove-button" data-request-remove="'+safe(x.id)+'">×</button></div></div>').join('');
 $('cartItems').innerHTML=normal+extras;
 document.querySelectorAll('[data-minus]').forEach(b=>b.onclick=()=>changeQty(b.dataset.minus,-1));document.querySelectorAll('[data-plus]').forEach(b=>b.onclick=()=>changeQty(b.dataset.plus,1));document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{cart.splice(Number(b.dataset.remove),1);renderCart();});document.querySelectorAll('[data-request-remove]').forEach(b=>b.onclick=()=>{requestedCart=requestedCart.filter(x=>x.id!==b.dataset.requestRemove);renderCart();});
 renderMyProductRequests();
}
function renderMyProductRequests(){
 const host=$('myProductRequestList');if(!host)return;
 host.innerHTML=myProductRequests.map(r=>{const st=r.status,price=r.quoted_price==null?'':money(r.quoted_price),act=st==='available'?'<div class="request-customer-actions"><button class="primary-button" data-accept-product-request="'+safe(r.id)+'">Add to cart · '+price+'</button><button class="secondary-button" data-decline-product-request="'+safe(r.id)+'">Decline</button></div>':st==='accepted'?'<button class="secondary-button" data-readd-product-request="'+safe(r.id)+'">Add to cart · '+price+'</button>':'',msg={pending:'Waiting for store response',available:'Available · Price confirmed',unavailable:'Sorry, unavailable',accepted:'Accepted',declined:'Declined'}[st]||st;return '<div class="product-request-status-card"><div><strong>'+safe(r.product_name)+'</strong><small>Quantity: '+r.quantity+'</small><small>'+safe(msg)+(price?' · '+price:'')+'</small>'+(r.admin_note?'<small>'+safe(r.admin_note)+'</small>':'')+'</div>'+act+'</div>';}).join('')||'<p class="fine-print">Your product requests and replies appear here.</p>';
 host.querySelectorAll('[data-accept-product-request]').forEach(b=>b.onclick=()=>respondToProductRequest(b.dataset.acceptProductRequest,true));host.querySelectorAll('[data-decline-product-request]').forEach(b=>b.onclick=()=>respondToProductRequest(b.dataset.declineProductRequest,false));host.querySelectorAll('[data-readd-product-request]').forEach(b=>b.onclick=()=>addRequestedProductToCart(b.dataset.readdProductRequest));
}
async function loadMyProductRequests(){if(!user){myProductRequests=[];renderMyProductRequests();return;}const {data,error}=await db.from('product_requests').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);if(error){console.error(error);return;}myProductRequests=data||[];renderMyProductRequests();}
async function submitProductRequest(){const name=$('productRequestName').value.trim(),qty=Number($('productRequestQuantity').value||1),b=$('submitProductRequest');if(name.length<2){showNotice('Enter a product name','Tell us which product you want.');return;}if(!Number.isInteger(qty)||qty<1||qty>99){showNotice('Check quantity','Enter a quantity from 1 to 99.');return;}b.disabled=true;try{if(!user){const {data,error}=await db.auth.signInAnonymously();if(error)throw error;user=data.user;await loadProfile();}const {error}=await db.from('product_requests').insert({user_id:user.id,product_name:name,quantity:qty,status:'pending'});if(error)throw error;$('productRequestName').value='';$('productRequestQuantity').value='1';await loadMyProductRequests();showNotice('Request sent','We will check availability and send you a price.');}catch(error){showNotice('Could not send request',error.message);}finally{b.disabled=false;}}
function addRequestedProductToCart(id){const r=myProductRequests.find(x=>x.id===id);if(!r||!['available','accepted'].includes(r.status)||r.quoted_price==null)return;if(!requestedCart.some(x=>x.id===id))requestedCart.push({id:r.id,product_name:r.product_name,quantity:Number(r.quantity||1),unit_price:Number(r.quoted_price)});renderCart();}
async function respondToProductRequest(id,accept){try{const {data,error}=await db.from('product_requests').update({status:accept?'accepted':'declined',updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).eq('status','available').select('id').maybeSingle();if(error)throw error;if(!data)throw Error('This price is no longer available. Refresh your requests.');await loadMyProductRequests();if(accept)addRequestedProductToCart(id);}catch(error){showNotice('Could not update request',error.message);}}
async function loadAdminProductRequests(){const host=$('adminProductRequestList');if(!host)return;const {data,error}=await db.from('product_requests').select('*').order('created_at',{ascending:false}).limit(200);if(error){host.textContent=error.message;return;}const ids=[...new Set((data||[]).map(x=>x.user_id))],{data:customers}=ids.length?await db.from('profiles').select('id,full_name,phone').in('id',ids):{data:[]},byId=new Map((customers||[]).map(x=>[x.id,x]));host.innerHTML=(data||[]).map(r=>{const c=byId.get(r.user_id),st=r.status;return '<div class="admin-product-request-card"><div class="admin-product-request-head"><div><strong>'+safe(r.product_name)+'</strong><small>Qty '+r.quantity+' · '+safe(c?.full_name||'Guest')+' · '+safe(c?.phone||'No phone')+'</small><small>'+safe(new Date(r.created_at).toLocaleString())+'</small></div><span class="status-pill">'+safe(st)+'</span></div>'+(st==='pending'||st==='available'?'<label class="field-label">Price (₹)<input type="number" min="0.01" step="0.01" data-request-price="'+safe(r.id)+'" value="'+(r.quoted_price??'')+'"></label><div class="request-admin-actions"><button class="primary-button" data-request-available="'+safe(r.id)+'">Available · Send price</button><button class="secondary-button" data-request-unavailable="'+safe(r.id)+'">Not available</button></div>':'')+'</div>';}).join('')||'<p class="empty-state">No product requests yet.</p>';host.querySelectorAll('[data-request-available]').forEach(b=>b.onclick=()=>updateAdminProductRequest(b.dataset.requestAvailable,'available'));host.querySelectorAll('[data-request-unavailable]').forEach(b=>b.onclick=()=>updateAdminProductRequest(b.dataset.requestUnavailable,'unavailable'));}
async function updateAdminProductRequest(id,status){if(!profile?.is_admin)return;const raw=document.querySelector('[data-request-price="'+id+'"]')?.value,price=Number(raw);if(status==='available'&&(!raw||!Number.isFinite(price)||price<=0)){showNotice('Enter product price','Enter a price before marking available.');return;}const {error}=await db.from('product_requests').update({status,quoted_price:status==='available'?price:null,updated_at:new Date().toISOString()}).eq('id',id);if(error){showNotice('Could not update request',error.message);return;}await loadAdminProductRequests();showNotice(status==='available'?'Price sent':'Request updated',status==='available'?'Customer can accept or decline this price.':'Customer will be told the item is unavailable.');}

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
  if (selectedDetailProduct) openProductDetails(selectedDetailProduct.id);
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
      catch (error) { $('deliveryQuoteStatus').textContent = error.message; await calculateDelivery(); }
    });
  }
  setTimeout(() => deliveryMap.invalidateSize(), 150);
}

function useCurrentLocation() {
  const button = $('useCurrentLocation');
  const status = $('deliveryQuoteStatus');
  if (!window.isSecureContext) {
    status.textContent = 'Location needs a secure HTTPS connection. Use the map or enter your address manually.';
    showNotice('Secure connection required', 'Open Liliya Mart using its HTTPS website address, then allow location access in your browser.');
    return;
  }
  if (!navigator.geolocation) {
    status.textContent = 'Location is not supported by this browser. Choose your point on the map or enter the address.';
    showNotice('Location unavailable', 'Your browser does not provide location access.');
    return;
  }

  const originalLabel = button?.textContent || '◎ Use my current location';
  if (button) { button.disabled = true; button.textContent = 'Finding your location…'; }
  status.textContent = 'Requesting location permission…';

  navigator.geolocation.getCurrentPosition(async position => {
    try {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;
      selectedDeliveryCoords = [lon, lat];
      initDeliveryMap();
      if (!deliveryMap) throw new Error('The map is still loading. Please try again.');
      deliveryMap.setView([lat, lon], 17);
      if (deliveryMarker) deliveryMarker.setLatLng([lat, lon]);
      else deliveryMarker = L.marker([lat, lon]).addTo(deliveryMap);
      status.textContent = 'Location found. Getting your address…';
      try {
        await reverseGeocode(lat, lon);
      } catch (error) {
        status.textContent = 'Your location is pinned. Please enter your house/street address manually.';
        await calculateDelivery();
      }
    } catch (error) {
      status.textContent = error.message || 'Could not use this location. Choose a point on the map.';
    } finally {
      if (button) { button.disabled = false; button.textContent = originalLabel; }
    }
  }, error => {
    const message = error.code === 1
      ? 'Location permission is blocked. In Chrome, tap the site icon beside the address, open Permissions, allow Location, then try again.'
      : error.code === 2
        ? 'Your phone could not determine its location. Turn on device Location/GPS and try again.'
        : 'Location request timed out. Turn on GPS, move outdoors or near a window, and try again.';
    status.textContent = message;
    showNotice('Could not get current location', message);
    if (button) { button.disabled = false; button.textContent = originalLabel; }
  }, { enableHighAccuracy:false, timeout:30000, maximumAge:120000 });
}

// ==========================================
// CHECKOUT AND MANUAL UPI PAYMENT
// ==========================================

function openCheckout() {
  if (!cart.length) { showNotice('Empty cart', 'Add products before checkout.'); return; }
  const saved = pendingCheckoutData || {};
  pendingCheckoutData = null;
  pendingPayment = false;
  deliveryFee = saved.deliveryFee == null ? 0 : Number(saved.deliveryFee);
  deliveryDistanceKm = Number(saved.deliveryDistanceKm || 0);
  deliveryQuoteReady = saved.deliveryQuoteReady == null ? false : Boolean(saved.deliveryQuoteReady);
  $('deliveryQuoteStatus').textContent = deliveryQuoteReady
    ? (deliveryDistanceKm ? 'Road distance: '+deliveryDistanceKm.toFixed(1)+' km. Delivery: '+money(deliveryFee) : 'Within Liliya Mota: '+(cartWeightKg()>=50?'₹100 delivery (50 kg or more)':cartWeightKg()>20?'₹50 delivery (above 20 kg)':'₹20 delivery (up to 20 kg)'))
    : 'Enter your delivery address or use your current location. Delivery charge will calculate automatically.';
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
  if (!deliveryQuoteReady && ($('deliveryAddress').value.trim() || selectedDeliveryCoords)) {
    calculateDelivery();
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

  if (!cart.length&&!requestedCart.length) { showNotice('Empty cart','Add products before checkout.'); return; }
  if(cart.some(item=>isVegetableProduct(products.find(p=>p.id===item.id)))&&!vegetableShopOpen()){showNotice('Vegetable shop closed','Vegetable orders must be submitted between 9:00 AM and 8:00 PM.');return;}
  if(cart.some(item=>isVegetableProduct(products.find(p=>p.id===item.id)))){await loadDailyVegPrices();for(const item of cart){const p=products.find(x=>x.id===item.id);if(isVegetableProduct(p)){const quote=vegPriceQuote(p,Math.round(Number(item.quantity||0)*1000));if(!quote){showNotice('Vegetable price changed','Today\'s price is no longer available for '+p.name+'. Please return to the product and choose another quantity.');return;}item.customPrice=quote.unitPricePerKg;}}renderCart();}
  const addressText = $('deliveryAddress').value.trim();
  const villageText = $('deliveryVillage').value.trim();
  if (!villageText || (!addressText && !selectedDeliveryCoords)) {
    showNotice('Delivery location required', 'Enter your house/street address or tap Use my current location and confirm the map point.');
    return;
  }
  if (!deliveryQuoteReady) {
    showNotice('Delivery charge not ready', 'Wait for the delivery charge to calculate. Check the address or choose your map location again.');
    return;
  }
  const customerName=$('deliveryName').value.trim();
  const customerPhone=$('deliveryPhone').value.replace(/\D/g,'');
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
      if(anonymousError) throw new Error('Checkout needs Supabase Anonymous Sign-Ins enabled. In Supabase open Authentication → Sign In / Providers → Anonymous Sign-Ins, turn it ON, then retry. '+anonymousError.message);
      user=anonymousSession.user;
    }

    const orderItems = cart.map((item,cartIndex) => ({...item,cartIndex}));
    const requestedItemsSnapshot=requestedCart.map(x=>({request_id:x.id,product_name:x.product_name,quantity:Number(x.quantity),unit_price:Number(x.unit_price)}));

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
          payment_status:'pending_availability_confirmation',
          requested_items:requestedItemsSnapshot
        }
      })
      .select()
      .single();

    if (orderError) throw orderError;

    const rows = orderItems.map(item => {
      const product=products.find(p=>p.id===item.id),customText=item.customization?Object.entries(item.customization).map(([k,v])=>k+': '+v).join(' / '):'';
      return {order_id:order.id,product_id:item.id,product_name:(product?.name||'Product')+(customText?' ('+customText+')':''),unit_price:Number(discountedUnitPrice(item).toFixed(2)),quantity:item.quantity};
    });

    if(rows.length){const {error:itemsError}=await db.from('order_items').insert(rows);if(itemsError)throw itemsError;}

    cart = [];
    requestedCart = [];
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

async function openCustomerProfile() {
  await refreshSession();await loadStoreSettings();
  const saved=customerDetails || {};
  const metadata=user?.user_metadata || {};
  const name=saved.name || metadata.full_name || profile?.full_name || 'Guest customer';
  const phone=saved.phone || metadata.phone || profile?.phone || '';
  const email=user?.email || '';
  $('profileCustomerName').textContent=name;
  $('profileCustomerContact').textContent=email || phone || 'Guest checkout';
  $('profileNameValue').textContent=name==='Guest customer'?'Not added':name;
  $('profilePhoneValue').textContent=phone || 'Not added';
  $('profileEmailValue').textContent=email || 'Not added';
  $('settingsNameValue').textContent=name==='Guest customer'?'Not added':name;
  $('settingsPhoneValue').textContent=phone || 'Not added';
  $('settingsEmailValue').textContent=email || 'Not added';renderPublicContact();
  $('profileAccountAction').textContent=user && !user.is_anonymous ? 'Account signed in' : 'Sign in / Create account';
  $('profileAccountAction').disabled=!!(user && !user.is_anonymous);
  $('profileSignOut').classList.toggle('hidden',!user || user.is_anonymous);
  await switchView('profile');
  if(!user) { $('profileOrderHistory').innerHTML='<p class="empty-state">Your orders placed on this device will appear here.</p>'; return; }
  const {data,error}=await db.from('orders').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(30);
  if(error) { $('profileOrderHistory').textContent=error.message; return; }
  $('profileOrderHistory').innerHTML=(data||[]).map(order=>{const shipping=order.shipping_address||{};const refund=Number(shipping.refund_due||0);return '<div class="order-card"><div><strong>Order '+safe(order.id.slice(0,8))+'</strong><small>'+new Date(order.created_at).toLocaleString()+'</small><small>'+money(order.total_amount)+'</small>'+(refund>0?'<small class="refund-note">Refund due: '+money(refund)+' · '+(shipping.refund_paid?'Paid':'Being processed')+'</small>':'')+'</div><span class="status-pill">'+safe(order.status||'pending')+'</span></div>';}).join('') || '<p class="empty-state">No orders yet.</p>';
}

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
  await loadStoreSettings();
  await Promise.all([
    loadAdminDashboard(),
    loadAdminProducts(),
    loadAdminVegetablePrices(),
    loadAdminCategories(),
    loadAdminOrders(),
    loadAdminProductRequests(),
    loadAdminCustomers(),
    loadAdminShops(),
    loadAdminPromotions()]);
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
  if(!confirm((shouldBan?'Block':'Restore')+' this customer? '+(shouldBan?'They will be prevented from placing orders.':'They will be allowed to order again.')))return;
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


async function loadOwnerPortal(openDialog=true) {
  if(!user || profile?.is_admin) return;
  const {data,error}=await db.from('shops').select('*').eq('owner_id',user.id).maybeSingle();
  if(error){console.error('Shop lookup failed',error);return;}
  ownerShop=data||null;
  if(!ownerShop) return;
  renderAccountButton();
  $('ownerShopTitle').textContent=ownerShop.name;
  $('ownerShopStatus').textContent=ownerShop.status==='active'?'Your shop is live':'Application status: '+ownerShop.status+'. Admin approval is required before products can be published.';
  $('ownerAddProduct').disabled=ownerShop.status!=='active';
  const {data:rows,error:productError}=await db.from('products').select('*').eq('shop_id',ownerShop.id).order('created_at',{ascending:false});
  if(productError){$('ownerProductList').textContent=productError.message;return;}
  ownerProducts=rows||[];
  $('ownerProductList').innerHTML=ownerProducts.map(p=>'<div class="admin-row"><div><strong>'+safe(p.name)+'</strong><small>'+money(p.price)+' • '+(p.active?'Active':'Hidden')+'</small></div><button data-owner-edit="'+safe(p.id)+'">Edit</button><button data-owner-delete="'+safe(p.id)+'">Delete</button></div>').join('')||'<p>No products added yet.</p>';
  document.querySelectorAll('[data-owner-edit]').forEach(b=>b.onclick=()=>editProduct(b.dataset.ownerEdit));
  document.querySelectorAll('[data-owner-delete]').forEach(b=>b.onclick=()=>deleteProduct(b.dataset.ownerDelete));
  if(openDialog && !$('ownerPortalDialog').open) $('ownerPortalDialog').showModal();
}
function renderShopDirectory() {
  const target=$('shopDirectoryList');
  if(!target)return;
  const preview=$('shopDirectoryPreview'); if(preview) preview.textContent=shops.length?shops.slice(0,3).map(s=>s.name).join(' • ')+(shops.length>3?' • + more':''):'No approved local shops yet.';
  const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});const activeShops=shops.filter(s=>(!s.display_start_date||s.display_start_date<=today)&&(!s.display_end_date||s.display_end_date>=today));const ranked=activeShops.map(s=>{let h=0;for(const ch of String(s.id)+today)h=(h*31+ch.charCodeAt(0))|0;return {...s,_rank:Math.abs(h)};});ranked.sort((a,b)=>{const ao=Number(a.manual_display_order||9999),bo=Number(b.manual_display_order||9999);return ao!==bo?ao-bo:a._rank-b._rank;});
  target.innerHTML=ranked.map(shop=>{const image=shop.banner_url||'',description=shop.description||'Explore products and services from this local shop.';return '<button class="shop-directory-card" type="button" data-shop-filter="'+safe(shop.id)+'" aria-label="Open '+safe(shop.name)+'">'+(image?'<img class="shop-directory-banner" src="'+safe(image)+'" alt="Shop banner" loading="lazy">':'<div class="shop-directory-banner shop-directory-banner-placeholder"><span>🏪</span></div>')+'<div class="shop-directory-card-copy"><span class="shop-directory-logo-wrap"><span class="shop-directory-logo-fallback" aria-hidden="true">🏪</span><strong>'+safe(shop.name)+'</strong></span><small>'+safe(description)+'</small><span class="shop-directory-arrow">›</span></div></button>';}).join('');
  if(!ranked.length) target.innerHTML='<p class="empty-state">No shops scheduled for display today.</p>';
  target.querySelectorAll('[data-shop-filter]').forEach(b=>b.onclick=async()=>{
    selectedShopFilter=b.dataset.shopFilter;selectedCategory='all';selectedShopCategory='all';
    const shop=shops.find(s=>s.id===selectedShopFilter);if(!shop)return;
    $('shopDetailName').textContent=shop.name;
    $('shopDetailDescription').textContent=shop.description||'Explore products and services from this local shop.';
    $('shopDetailAddress').textContent='⌖ '+(shop.address||shop.village||'Liliya Mota, Amreli, Gujarat');
    const banner=$('shopDetailBanner'),bannerUrl=shop.banner_url||'';
    banner.src=bannerUrl;banner.style.display=bannerUrl?'block':'none';banner.alt=shop.name+' banner';
    const phone=String(shop.phone||shop.mobile||'').replace(/[^0-9+]/g,'');
    $('shopCallButton').hidden=!phone;$('shopCallButton').href=phone?'tel:'+phone:'#';
    const rating=Number(shop.rating);$('shopRatingChip').textContent='⭐ '+(Number.isFinite(rating)&&rating>0?rating.toFixed(1):'Local Shop')+(shop.rating_count?' ('+shop.rating_count+')':'');
    $('shopHoursChip').textContent='◷ '+(shop.opening_hours||shop.hours||'Hours not added');
    $('shopDeliveryChip').textContent=shop.delivery_available===false?'🚚 Pickup only':'🚚 Delivery Available';
    const shopProducts=products.filter(p=>p.shop_id===shop.id&&p.active!==false);
    const catIds=[...new Set(shopProducts.map(p=>p.category_id).filter(Boolean))];
    const shopCats=categories.filter(c=>catIds.includes(c.id));
    $('shopCategoryTabs').innerHTML='<button type="button" class="shop-category-tab active" data-shop-category="all">All Products</button>'+shopCats.map(c=>'<button type="button" class="shop-category-tab" data-shop-category="'+safe(c.id)+'">'+safe(language==='gu'?c.name_gu||c.name:c.name)+'</button>').join('');
    $('shopCategoryTabs').querySelectorAll('[data-shop-category]').forEach(tab=>tab.onclick=()=>{
      selectedShopCategory=tab.dataset.shopCategory;
      $('shopCategoryTabs').querySelectorAll('.shop-category-tab').forEach(x=>x.classList.toggle('active',x===tab));
      renderProducts('shopProductGrid','shopProductCount','shopEmptyState');
    });
    renderProducts('shopProductGrid','shopProductCount','shopEmptyState');
    await switchView('shopdetail');
  });
}
async function openShopDirectory() {
  selectedShopFilter='all';
  renderShopDirectory();
  await switchView('shops');
}
async function createAdminShop(e){e.preventDefault();if(!profile?.is_admin)return;const name=$('newShopName').value.trim();if(!name)return;const btn=$('adminAddShopForm').querySelector('button[type=submit]');btn.disabled=true;try{const bf=$('newShopBanner').files?.[0],lf=$('newShopLogo').files?.[0],banner=bf?await uploadPromotionImage(bf):null,logo=lf?await uploadPromotionImage(lf):null;const {error}=await db.from('shops').insert({owner_id:null,name,phone:$('newShopPhone').value.trim()||null,address:$('newShopAddress').value.trim()||'Liliya Mota, Amreli, Gujarat',village:'Liliya Mota',description:$('newShopDescription').value.trim()||null,banner_url:banner,logo_url:logo,status:'active'});if(error)throw error;$('adminAddShopForm').reset();await loadAdminShops();await loadStore();showNotice('Shop added','The shop is now listed in Local Shops.');}catch(err){showNotice('Could not add shop',err.message||'Please try again.');}finally{btn.disabled=false;}}
async function createAdminShop(e){e.preventDefault();if(!profile?.is_admin)return;const name=$('newShopName').value.trim();if(!name)return;const btn=$('adminAddShopForm').querySelector('button[type=submit]');btn.disabled=true;try{const bf=$('newShopBanner').files?.[0],lf=$('newShopLogo').files?.[0],banner=bf?await uploadPromotionImage(bf):null,logo=lf?await uploadPromotionImage(lf):null;const {error}=await db.from('shops').insert({owner_id:null,name,phone:$('newShopPhone').value.trim()||null,address:$('newShopAddress').value.trim()||'Liliya Mota, Amreli, Gujarat',village:'Liliya Mota',description:$('newShopDescription').value.trim()||null,banner_url:banner,logo_url:logo,status:'active'});if(error)throw error;$('adminAddShopForm').reset();await loadAdminShops();await loadStore();showNotice('Shop added','The shop is now listed in Local Shops.');}catch(err){showNotice('Could not add shop',err.message||'Please try again.');}finally{btn.disabled=false;}}
async function loadAdminShops() {
  const {data,error}=await db.from('shops').select('*').order('created_at',{ascending:false});
  if(error){$('adminShopList').textContent=error.message;return;}
  $('adminShopList').innerHTML=(data||[]).map(shop=>'<div class="admin-shop-card" data-admin-shop="'+safe(shop.id)+'">'+
    '<div class="admin-shop-card-heading"><div><strong>'+safe(shop.name)+'</strong><small>'+safe(shop.address||shop.village||'')+' • '+safe(shop.status)+'</small></div>'+
    (shop.status==='pending'?'<button type="button" data-approve-shop="'+safe(shop.id)+'">Approve</button>':'')+'</div>'+
    '<label class="field-label">Shop banner image</label>'+
    (shop.banner_url||shop.logo_url?'<img class="admin-shop-banner-preview" src="'+safe(shop.banner_url||shop.logo_url)+'" alt="'+safe(shop.name)+' banner">':'<div class="admin-shop-banner-empty">Upload a wide shop banner image</div>')+
    '<input type="file" accept="image/jpeg,image/png,image/webp" data-shop-banner-file="'+safe(shop.id)+'">'+
    '<label class="field-label">Shop logo</label><input type="file" accept="image/jpeg,image/png,image/webp" data-shop-logo-file="'+safe(shop.id)+'">'+
    '<label class="field-label">Short description</label><textarea rows="2" maxlength="220" data-shop-description="'+safe(shop.id)+'" placeholder="What does this shop sell or offer?">'+safe(shop.description||'')+'</textarea>'+
    '<div class="admin-shop-schedule"><label>From<input type="date" data-shop-start="'+safe(shop.id)+'" value="'+safe(shop.display_start_date||'')+'"></label><label>Until<input type="date" data-shop-end="'+safe(shop.id)+'" value="'+safe(shop.display_end_date||'')+'"></label><label>Position<input type="number" min="1" data-shop-order="'+safe(shop.id)+'" value="'+safe(shop.manual_display_order||'')+'" placeholder="Random"></label></div>'+
    '<button type="button" class="primary-button full-width" data-save-shop-banner="'+safe(shop.id)+'">Save shop details & schedule</button></div>').join('')||'<p>No shop applications yet.</p>';
  document.querySelectorAll('[data-approve-shop]').forEach(b=>b.onclick=async()=>{
    const {error}=await db.from('shops').update({status:'active',updated_at:new Date().toISOString()}).eq('id',b.dataset.approveShop);
    if(error){showNotice('Could not approve shop',error.message);return;}
    await loadAdminShops();await loadStore();showNotice('Shop approved','The shop and its products can now appear in the marketplace.');
  });
  document.querySelectorAll('[data-save-shop-banner]').forEach(b=>b.onclick=async()=>{
    const id=b.dataset.saveShopBanner,shop=(data||[]).find(row=>row.id===id),file=document.querySelector('[data-shop-banner-file="'+id+'"]')?.files?.[0],logoFile=document.querySelector('[data-shop-logo-file="'+id+'"]')?.files?.[0],description=document.querySelector('[data-shop-description="'+id+'"]')?.value.trim()||'';
    if(!shop)return;
    b.disabled=true;b.textContent='Saving...';
    try{
      let bannerUrl=shop.banner_url||shop.logo_url||null,logoUrl=shop.logo_url||null;if(file)bannerUrl=await uploadPromotionImage(file);if(logoFile)logoUrl=await uploadPromotionImage(logoFile);const start=document.querySelector('[data-shop-start="'+id+'"]')?.value||null,end=document.querySelector('[data-shop-end="'+id+'"]')?.value||null,order=document.querySelector('[data-shop-order="'+id+'"]')?.value||null;if(start&&end&&end<start)throw new Error('End date must be on or after start date.');const {error}=await db.from('shops').update({banner_url:bannerUrl,logo_url:logoUrl,description,display_start_date:start,display_end_date:end,manual_display_order:order?Number(order):null,updated_at:new Date().toISOString()}).eq('id',id);
      if(error)throw error;
      await loadStore();await loadAdminShops();showNotice('Shop updated','The shop banner and description are now saved.');
    }catch(error){showNotice('Could not save shop',error.message||'Please try again.');b.disabled=false;b.textContent='Save shop banner & details';}
  });
}

let adminProductRows = [];
function renderAdminProductRows(){
  const query=($('adminProductSearch')?.value||'').trim().toLowerCase();
  const categoryId=$('adminProductCategoryFilter')?.value||'all';
  const category=categories.find(c=>c.id===categoryId);
  const rows=adminProductRows.filter(p=>{
    const categorySlug=String(category?.name||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
    const matchesCategory=categoryId==='all'||p.category_id===categoryId||String(p.category||'').toLowerCase()===String(category?.name||'').toLowerCase()||String(p.category||'').toLowerCase()===categorySlug;
    const matchesSearch=!query||[p.name,p.name_gu,p.category].some(v=>String(v||'').toLowerCase().includes(query));
    return matchesCategory&&matchesSearch;
  });
  $('adminProductList').innerHTML=rows.map(p=>'<div class="admin-row"><div class="admin-product-info">'+(p.image_url?'<img class="admin-product-thumb" src="'+safe(p.image_url)+'" alt="">':'<span class="admin-product-thumb admin-product-placeholder">🛍️</span>')+'<div><strong>'+safe(p.name)+'</strong><small>'+money(p.price)+' • Admin stock: '+Number(p.stock_quantity??p.stock??0)+' • '+(p.is_available===false?'Unavailable':'Available')+'</small></div></div><div class="admin-actions"><button data-edit-product="'+safe(p.id)+'">Edit</button><button data-delete-product="'+safe(p.id)+'">Delete</button></div></div>').join('')||'<p class="empty-state">No matching products. Try another category or search.</p>';
  document.querySelectorAll('[data-edit-product]').forEach(b=>b.onclick=()=>editProduct(b.dataset.editProduct));
  document.querySelectorAll('[data-delete-product]').forEach(b=>b.onclick=()=>deleteProduct(b.dataset.deleteProduct));
}

async function loadAdminVegetablePrices(){
 const host=$('adminVegetablePriceList');if(!host)return;
 const rows=products.filter(isVegetableProduct).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
 if(!rows.length){host.innerHTML='<p class="empty-state">Add products under the Vegetables category first.</p>';return;}
 const result=await db.from('vegetable_daily_prices').select('product_id,price_options,is_available,bulk_discount_min_grams,bulk_discount_per_kg').eq('effective_date',indiaDateKey()).in('product_id',rows.map(p=>p.id));
 if(result.error){host.textContent=result.error.message;return;}
 const saved=Object.fromEntries((result.data||[]).map(x=>[x.product_id,x]));
 host.innerHTML=rows.map(p=>{
  const d=saved[p.id],opts=Array.isArray(d?.price_options)?d.price_options:[];
  const tiers=VEG_QUANTITY_PRESETS.map(g=>{const v=opts.find(x=>Number(x.grams)===g);return '<label><span>'+vegLabel(g)+'</span><div class="veg-price-input"><span>₹</span><input type="number" min="0" step="0.5" inputmode="decimal" placeholder="Price" data-tier="'+g+'" value="'+(v?Number(v.price):'')+'"></div></label>';}).join('');
  return '<article class="veg-admin-card" data-veg-card="'+safe(p.id)+'"><div class="veg-admin-head"><div><strong>'+safe(p.name)+'</strong><small>'+(d?'Price updated today':'Not updated today')+'</small></div><label><input type="checkbox" data-enabled '+(d?.is_available===false?'':'checked')+'> Available</label></div><div class="veg-tier-grid">'+tiers+'</div><div class="veg-bulk-discount"><strong>Bulk discount (optional)</strong><label>Minimum quantity (kg)<input type="number" min="0" step="0.05" data-bulk-min placeholder="e.g. 2" value="'+(Number(d?.bulk_discount_min_grams||0)/1000||'')+'"></label><label>Discount per kg (₹)<input type="number" min="0" step="0.5" data-bulk-off placeholder="e.g. 10" value="'+(Number(d?.bulk_discount_per_kg||0)||'')+'"></label></div><div class="veg-admin-foot"><small>Exact quantities use their entered price. Other quantities use the nearest lower tier rate per gram. Bulk discount applies to every kg once the minimum quantity is reached.</small><button class="primary-button" type="button" data-save="'+safe(p.id)+'">Save today prices</button></div></article>';
 }).join('');
 host.querySelectorAll('[data-save]').forEach(button=>button.onclick=async()=>{
  const id=button.dataset.save,p=rows.find(x=>x.id===id),card=button.closest('[data-veg-card]');
  const options=VEG_QUANTITY_PRESETS.map(g=>{const input=card.querySelector('[data-tier="'+g+'"]');return {grams:g,price:Number(input.value),filled:input.value.trim()!==''};}).filter(x=>x.filled&&Number.isFinite(x.price)&&x.price>=0).map(x=>({grams:x.grams,price:x.price}));
  const available=card.querySelector('[data-enabled]').checked;
  const bulkMinKg=Number(card.querySelector('[data-bulk-min]').value||0),bulkOff=Number(card.querySelector('[data-bulk-off]').value||0);
  if((bulkMinKg>0)!==(bulkOff>0)||bulkMinKg<0||bulkOff<0){showNotice('Check bulk discount','Enter both a minimum quantity and a discount per kg, or leave both blank.');return;}
  if(!options.length){showNotice('Add at least one price','Enter a price for one or more quantities.');return;}
  button.disabled=true;
  try{
   const base=options.find(x=>x.grams===1000)||options[0],basePrice=Number(base.price)/(Number(base.grams)/1000);
   const saved=await db.from('vegetable_daily_prices').upsert({product_id:id,shop_id:p.shop_id||null,effective_date:indiaDateKey(),price:basePrice,price_options:options,bulk_discount_min_grams:Math.round(bulkMinKg*1000),bulk_discount_per_kg:bulkOff,is_available:available,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:'product_id,effective_date'});
   if(saved.error)throw saved.error;
   showNotice('Prices saved',p.name+' • '+options.length+' quantity prices saved.');
   await loadDailyVegPrices();await loadAdminVegetablePrices();renderProducts();
  }catch(error){showNotice('Could not save prices',error.message||'Try again.');button.disabled=false;}
 });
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
  // Keep the admin's full product records available to the editor, including hidden shop items.
  products = [...products.filter(p => !(data || []).some(row => row.id === p.id)), ...(data || [])];
  adminProductRows=data||[];
  const filter=$('adminProductCategoryFilter');
  if(filter){const previous=filter.value;filter.innerHTML='<option value="all">All categories</option>'+categories.filter(c=>c.id!=='all').map(c=>'<option value="'+safe(c.id)+'">'+safe(c.name)+'</option>').join('');filter.value=[...filter.options].some(o=>o.value===previous)?previous:'all';}
  renderAdminProductRows();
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
    const shipping = o.shipping_address && typeof o.shipping_address === 'object' ? o.shipping_address : {};
    const lines = (itemsByOrder.get(o.id) || []).map(item => {
      const p = productById.get(item.product_id);
      return '<small>• ' + safe(p?.name || 'Product') + ' × ' +
        safe(p ? formatQuantity(p, Number(item.quantity)) : String(item.quantity)) +
        (p?.price != null ? ' — ' + money(p.price * item.quantity) : '') + '</small>';
    }).join('')+(Array.isArray(shipping.requested_items)?shipping.requested_items.map(x=>'<small>• '+safe(x.product_name)+' × '+safe(String(x.quantity))+' — '+money(x.unit_price)+' (customer request)</small>').join(''):'');
    const status = o.status || 'pending';
    const customer=customerById.get(o.user_id);
    const deliveryLabel = [shipping.address, shipping.village, shipping.landmark].filter(Boolean).join(', ');
    const deliveryPhone = shipping.phone || customer?.phone || '';
    const mapQuery = shipping.latitude != null && shipping.longitude != null
      ? shipping.latitude + ',' + shipping.longitude
      : [shipping.address, shipping.village, shipping.landmark, 'Amreli, Gujarat, India'].filter(Boolean).join(', ');
    const deliveryMapUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapQuery);
    const canCancel=!['cancelled','delivered','completed'].includes(status);
    const nextAction=status==='pending_availability'||status==='pending'
      ? '<button data-order-status="'+safe(o.id)+'" data-status="confirmed">Confirm available</button>'
      : status==='confirmed'
        ? '<button data-order-status="'+safe(o.id)+'" data-status="delivered">Mark delivered</button>'
        : '';
    return '<div class="order-card"><div><strong>Order ' + safe(String(o.id).slice(0,8)) +
      '</strong><small>' + safe(new Date(o.created_at).toLocaleString()) +
      '</small><small>Customer: ' + safe(shipping.name || customer?.full_name || 'Customer') + ' • ' + safe(deliveryPhone || 'Phone unavailable') + '</small>' +
      '<small>Total: ' + money(o.total_amount) + ' (including delivery ' + money(Number(shipping.delivery_fee || 0)) + ')</small>' +
      '<div class="order-reconcile"><label>Actual shop bill (₹)<input type="number" min="0" step="0.01" data-market-bill="'+safe(o.id)+'" value="'+(shipping.market_bill_amount==null?'':safe(shipping.market_bill_amount))+'"></label><button type="button" data-save-market-bill="'+safe(o.id)+'">Save bill & calculate refund</button>'+(shipping.refund_due!=null?'<small>Refund due: '+money(shipping.refund_due)+(shipping.refund_paid?' · Paid':' · Pending')+'</small>'+(Number(shipping.refund_due)>0&&!shipping.refund_paid?'<button type="button" data-mark-refund-paid="'+safe(o.id)+'">Mark refund paid</button>':''):'')+'</div>'+
      '<div class="order-line-items">' + (lines || '<small>Items unavailable</small>') + '</div>' +
      '<small>Deliver to: ' + safe(deliveryLabel || 'Address not provided') + '</small>' +
      (shipping.latitude != null && shipping.longitude != null ? '<small>GPS: ' + safe(String(shipping.latitude)) + ', ' + safe(String(shipping.longitude)) + '</small>' : '') +
      '<a class="text-button" href="' + safe(deliveryMapUrl) + '" target="_blank" rel="noopener">Open delivery location in Maps ↗</a>' +
      (customer?.is_banned?'<small class="admin-warning">Customer is blocked</small>':'') +
      '</div><div class="admin-actions"><span class="status-pill">' + safe(status) + '</span>' +
      nextAction + (canCancel?'<button data-order-status="' + safe(o.id) + '" data-status="cancelled">Cancel</button>':'') +
      '</div></div>';
  }).join('') || '<p>No orders yet.</p>';

  document.querySelectorAll('[data-order-status]').forEach(b => {b.onclick = () => updateOrderStatus(b.dataset.orderStatus, b.dataset.status);});
  document.querySelectorAll('[data-mark-refund-paid]').forEach(b=>b.onclick=async()=>{const id=b.dataset.markRefundPaid;const order=(orders||[]).find(x=>x.id===id);if(!order)return;const shipping={...(order.shipping_address||{}),refund_paid:true,refund_paid_at:new Date().toISOString()};const {error}=await db.from('orders').update({shipping_address:shipping}).eq('id',id);if(error){showNotice('Could not update refund',error.message);return;}await loadAdminOrders();showNotice('Refund marked paid','Record updated. Make sure the money has actually been sent to the customer.');});
  document.querySelectorAll('[data-save-market-bill]').forEach(b=>b.onclick=async()=>{const id=b.dataset.saveMarketBill,raw=document.querySelector('[data-market-bill="'+id+'"]')?.value;if(raw===''||!Number.isFinite(Number(raw))||Number(raw)<0){showNotice('Enter actual bill','Enter the final shop bill amount.');return;}const order=(orders||[]).find(x=>x.id===id);if(!order)return;const shipping={...(order.shipping_address||{})};const estimated=Math.max(0,Number(order.total_amount||0)-Number(shipping.delivery_fee||0)),actual=Number(raw),refund=Math.max(0,Number((estimated-actual).toFixed(2)));shipping.market_bill_amount=actual;shipping.refund_due=refund;shipping.reconciled_at=new Date().toISOString();shipping.reconciliation_note=actual>estimated?'Actual bill exceeds estimate; customer approval required before collecting any extra amount.':'Difference is refundable to customer.';const {error}=await db.from('orders').update({shipping_address:shipping}).eq('id',id);if(error){showNotice('Could not save bill',error.message);return;}await loadAdminOrders();showNotice('Bill saved',refund>0?'Refund due: '+money(refund):actual>estimated?'Do not collect the difference without customer approval.':'No refund due.');});
}

async function updateOrderStatus(id, status) {
  if (!profile?.is_admin && !ownerShop) return;
  if(status==='cancelled' && !confirm('Cancel this order?')) return;
  const { error } = await db.from('orders').update({ status }).eq('id', id);
  if (error) { showNotice('Could not update order', error.message); return; }
  await loadAdminOrders();
  showNotice('Order updated', status === 'confirmed' ? 'Availability confirmed. Collect payment from the customer next.' : status === 'delivered' ? 'Order marked as delivered.' : 'Order cancelled.');
}

function editProduct(id, presetCategoryId=null, presetName='') {
  editingType = 'product';
  const p = products.find(x => x.id === id) || ownerProducts.find(x => x.id === id);
  $('editTitle').textContent = p ? 'Edit product' : 'Add product';
  editingProductShopId = p?.shop_id || null;
  $('editId').value = p?.id || '';
  $('editProductFields').classList.remove('hidden');
  $('editCategoryFields').classList.add('hidden');
  $('pCategory').innerHTML = categories.filter(c => c.id !== 'all')
    .map(c => '<option value="' + safe(c.id) + '">' + safe(c.name) + '</option>').join('');
  $('pName').value = p?.name || '';
  $('pNameGu').value = p?.name_gu || '';
  $('pCategory').value = p?.category_id || presetCategoryId || '';
  if(!p && presetName){$('pName').value=presetName;$('pNameGu').value=presetName==='Mava'?'માવો':'';}
  $('pPrice').value = p?.price ?? '';
  $('pCustomBuilderEnabled').checked=!!customBuilders[p?.id]||/pan\s*&\s*mava|પાન અને માવા/i.test(categories.find(c=>c.id===(p?.category_id||$('pCategory').value))?.name||'');
  $('pBuilderGroups').value=(customBuilders[p?.id]?.option_groups||[]).map(g=>g.name+': '+(g.options||[]).join(', ')).join('\n');
  $('pBuilderCombinations').value=(customBuilders[p?.id]?.combinations||[]).map(c=>(c.values||[]).join(' | ')+' | '+c.price).join('\n');
  const savedUnit=String(p?.unit||'1 piece').trim();const fixedPack=savedUnit.match(/^([0-9]+(?:\.[0-9]+)?)\s*(g|gm|gram|grams|ml|millilitre|milliliter)$/i);$('pUnit').value=p?(fixedPack?( /^(g|gm|gram|grams)$/i.test(fixedPack[2])?'g':'ml'):(isWeightProduct(p)?'kg':isLiquidProduct(p)?'ltr':'1 piece')):'1 piece';$('pPackSize').value=fixedPack?fixedPack[1]:'';togglePackSizeField();$('pTopBuyingOrder').value=p?.top_buying_order??'';$('pShop').innerHTML='<option value="">Liliya Mart / General</option>'+shops.map(s=>'<option value="'+safe(s.id)+'">'+safe(s.name)+'</option>').join('');$('pShop').value=p?.shop_id||'';const similarIds=Array.isArray(p?.similar_product_ids)?p.similar_product_ids:[];$('pSimilarProducts').innerHTML=products.filter(x=>x.id!==p?.id).map(x=>'<label><input type="checkbox" value="'+safe(x.id)+'" '+(similarIds.includes(x.id)?'checked':'')+'> '+safe(x.name)+'</label>').join('')||'<small>Add more products to select similar items.</small>';
  $('pStock').value = p?.stock_quantity ?? p?.stock ?? 0;
  const existingImages=productImageList(p?.image_url);
  $('pImage').value = existingImages.length===1?existingImages[0]:'';
  $('pImageFile').value = '';
  $('pImagePreview').src = existingImages[0] || '';
  $('pImagePreview').classList.toggle('hidden', !existingImages.length);
  $('pImagePreview').dataset.existingImages=JSON.stringify(existingImages);
  $('pImagePreviewList').innerHTML=existingImages.map((url,i)=>`<div class="admin-photo-thumb"><img src="${safe(url)}" alt="Saved product photo ${i+1}"><span>${i+1}</span></div>`).join('');
  $('pImageCount').textContent=existingImages.length?`${existingImages.length} photo(s) saved. Add up to ${5-existingImages.length} more.`:'No photos selected.';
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

async function uploadProductPhotos(){
 const files=Array.from($('pImageFile').files||[]);
 const existing=productImageList($('pImagePreview').dataset.existingImages||'');
 const pasted=$('pImage').value.trim();
 if(files.length+existing.length+(pasted&&!existing.includes(pasted)?1:0)>5)throw new Error('A product can have a maximum of 5 photos.');
 if(files.length&& !profile?.is_admin && (!ownerShop||ownerShop.status!=='active'))throw new Error('Your account is not approved to upload product photos. Sign in with the store admin account or use an approved shop-owner account.');
 const uploaded=[];
 for(let i=0;i<files.length;i++){
  const file=files[i];
  if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw new Error('Photo '+(i+1)+': choose JPG, PNG or WebP.');
  if(file.size>20*1024*1024)throw new Error('Photo '+(i+1)+' is larger than 20 MB. Choose a smaller image.');
  const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
  const path=(profile?.is_admin?'':('shop-'+ownerShop.id+'/'))+Date.now()+'-'+crypto.randomUUID()+'.'+extension;
  $('pImageCount').textContent='Uploading photo '+(i+1)+' of '+files.length+'…';
  const {error}=await db.storage.from('product-images').upload(path,file,{contentType:file.type,upsert:false});
  if(error)throw new Error('Photo upload failed: '+error.message+'. Check the product-images bucket and its upload permissions in Supabase.');
  uploaded.push(db.storage.from('product-images').getPublicUrl(path).data.publicUrl);
 }
 const all=[...existing,...(pasted&&!existing.includes(pasted)?[pasted]:[]),...uploaded].slice(0,5);
 return all.length>1?JSON.stringify(all):(all[0]||null);
}

async function saveEditor(e) {
  e.preventDefault();
  const form=$('editForm');
  const saveButton=form.querySelector('button[type="submit"]');
  const originalLabel=saveButton?.textContent||'Save';
  if (!profile?.is_admin && !ownerShop) {
    showNotice('Sign-in required','Your admin session was not recognised. Close this window, sign in again using the store admin account, then retry.');
    return;
  }
  if (!profile?.is_admin && editingType !== 'product') {
    showNotice('Admin access required','Only the store admin can edit categories.');
    return;
  }
  if(saveButton){saveButton.disabled=true;saveButton.textContent='Saving…';}
  try {
    const id = $('editId').value;
    let table, payload;
    if (editingType === 'product') {
      const categoryId = $('pCategory').value;
      const category = categories.find(c => c.id === categoryId);
      const active = $('pActive').checked;
      const stock = Number($('pStock').value || 0);
      let imageUrl;
      if(saveButton)saveButton.textContent='Uploading photos…';
      imageUrl = await uploadProductPhotos();
      payload = {
        name:$('pName').value.trim(), name_gu:$('pNameGu').value.trim() || null,
        category_id:categoryId || null, category:category?.name ? category.name.toLowerCase().trim().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'') : null,
        price:Number($('pPrice').value), unit:productUnitValue(),
        stock_quantity:stock, stock:stock, image_url:imageUrl,
        description:$('pDescription').value.trim() || null, active:active, is_available:active,
        top_buying_order:$('pTopBuyingOrder').value?Number($('pTopBuyingOrder').value):null,similar_product_ids:Array.from($('pSimilarProducts').querySelectorAll('input:checked')).map(x=>x.value),
        shop_id:profile?.is_admin ? ($('pShop').value || null) : ownerShop.id
      };
      table = 'products';
      if (!payload.name || !payload.name_gu || !Number.isFinite(payload.price) || payload.price < 0) {
        showNotice('Check product details', 'Enter the product name in both English and Gujarati, and a valid price.'); return;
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
    if(saveButton)saveButton.textContent='Saving product…';
    if(editingType==='product'){
      const result=id?await db.from('products').update(payload).eq('id',id).select('id').single():await db.from('products').insert(payload).select('id').single();
      if(result.error)throw new Error(result.error.message);const savedProductId=result.data.id;
      if(profile?.is_admin){if($('pCustomBuilderEnabled').checked){
        const groups=$('pBuilderGroups').value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const parts=line.split(':');return{name:parts.shift().trim(),options:parts.join(':').split(',').map(x=>x.trim()).filter(Boolean)};});
        const combinations=$('pBuilderCombinations').value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const parts=line.split('|').map(x=>x.trim());const price=Number(parts.pop());return{values:parts,price};});
        if(!groups.length||groups.some(g=>!g.name||!g.options.length)||!combinations.length||combinations.some(c=>c.values.length!==groups.length||!Number.isFinite(c.price)||c.price<0))throw new Error('Each combination must include one choice per group and a final valid price.');
        const saved=await db.from('product_custom_builders').upsert({product_id:savedProductId,option_groups:groups,combinations,updated_at:new Date().toISOString()},{onConflict:'product_id'});if(saved.error)throw saved.error;customBuilders[savedProductId]={option_groups:groups,combinations};
      }else{const removed=await db.from('product_custom_builders').delete().eq('product_id',savedProductId);if(removed.error)throw removed.error;delete customBuilders[savedProductId];}}
    }else{const result=id?await db.from(table).update(payload).eq('id',id):await db.from(table).insert(payload);if(result.error)throw new Error(result.error.message);}
    $('editDialog').close();
    await loadStore();
    if(profile?.is_admin) await loadAdmin(); else await loadOwnerPortal();
    showNotice('Saved successfully','Your product details and photos have been saved.');
  } catch(error) {
    console.error('Liliya Mart save failed:',error);
    showNotice('Could not save product',error?.message||'Unknown error. Check your internet connection and Supabase permissions.');
  } finally {
    if(saveButton){saveButton.disabled=false;saveButton.textContent=originalLabel;}
    if($('pImageCount'))$('pImageCount').textContent='Up to 5 JPG, PNG or WebP photos. Maximum 20 MB each.';
  }
}

async function deleteProduct(id) {
  if ((!profile?.is_admin && !ownerShop) || !confirm('Delete this product?')) return;
  const { error } = await db.from('products').delete().eq('id', id);
  if (error) { showNotice('Could not delete product', error.message); return; }
  await loadStore(); if(profile?.is_admin) await loadAdminProducts(); else await loadOwnerPortal();
}

async function deleteCategory(id) {
  if (!profile?.is_admin || !confirm('Delete this category? Products linked to it may prevent deletion.')) return;
  const { error } = await db.from('categories').delete().eq('id', id);
  if (error) { showNotice('Could not delete category', error.message); return; }
  selectedCategory = 'all'; await loadStore(); await loadAdminCategories();
}

let activeView = 'home';
const viewOrder = ['home','shops','shopdetail','cart','orders','profile','admin','product'];

function resizeActiveView() {
  const activePanel=document.querySelector('.view-track>.app-view[aria-hidden="false"]');
  if(!activePanel)return;
  $('viewTrack').style.height='auto';
}

function saveCurrentViewState() {
  try {
    const previous = JSON.parse(localStorage.getItem('liliya_last_view') || 'null') || {};
    localStorage.setItem('liliya_last_view', JSON.stringify({
      ...previous,
      view: activeView,
      productId: selectedDetailProduct?.id || previous.productId || null,
      shopId: selectedShopFilter || previous.shopId || 'all',
      scrollY: window.scrollY || 0,
      savedAt: Date.now()
    }));
  } catch (error) {
    console.warn('Could not save current page:', error);
  }
}

function readLastViewState() {
  try {
    const saved = JSON.parse(localStorage.getItem('liliya_last_view') || 'null');
    return saved && viewOrder.includes(saved.view) ? saved : {view:'home',scrollY:0};
  } catch {
    return {view:'home',scrollY:0};
  }
}

async function restoreLastView(savedState = readLastViewState()) {
  const saved = savedState || {view:'home',scrollY:0};
  const view = saved.view || 'home';
  if (view === 'product') {
    const product = products.find(p => p.id === saved.productId);
    if (product) { openProductDetails(product.id); return; }
    await switchView('home');
    return;
  }
  if (view === 'shopdetail') {
    const shop = shops.find(s => s.id === saved.shopId);
    if (shop) {
      selectedShopFilter = shop.id;
      $('shopDetailName').textContent = shop.name;
      $('shopDetailAddress').textContent = shop.address || shop.village || 'Liliya Mota';
      const banner = $('shopDetailBanner');
      banner.src = shop.banner_url || '';
      banner.style.display = shop.banner_url ? 'block' : 'none';
      banner.alt = shop.name + ' shop banner';
      renderProducts('shopProductGrid','shopProductCount','shopEmptyState');
      await switchView('shopdetail');
      return;
    }
    await switchView('shops');
    return;
  }
  if (view === 'profile') { await openCustomerProfile(); return; }
  if (view === 'orders') {
    if (user) { await switchView('orders'); await loadMyOrders(); return; }
    await switchView('home'); return;
  }
  if (view === 'admin') { await adminCheck(); return; }
  if (view === 'shops') { renderShopDirectory(); await switchView('shops'); return; }
  await switchView(view);
}

async function switchView(view) {
  if (!viewOrder.includes(view)) view = 'home';
  const previousIndex = viewOrder.indexOf(activeView);
  const index = viewOrder.indexOf(view);
  const direction = index >= previousIndex ? 'view-slide-from-right' : 'view-slide-from-left';
  activeView = view;
  document.body.classList.toggle('shop-detail-active', view === 'shopdetail');
  saveCurrentViewState();
  $('viewTrack').style.transform = 'none';
  document.querySelectorAll('.app-view').forEach((panel, i) => {
    const isActive = i === index;
    panel.classList.remove('view-slide-from-left', 'view-slide-from-right');
    panel.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    panel.inert = !isActive;
    if (isActive && previousIndex !== index) {
      void panel.offsetWidth;
      panel.classList.add(direction);
    }
  });
  document.querySelectorAll('.bottom-nav .nav-item').forEach(button => {
    button.classList.toggle('active', button.id === ({
      home:'homeNav', shops:'localShopNav', shopdetail:'localShopNav', cart:'cartNav', orders:'ordersNav', profile:'accountNav', admin:'adminNav'
    })[view]);
  });
  resizeActiveView();
  window.scrollTo({top:0, behavior:'instant'});
}

async function navigateToView(view) {
  if (view === 'profile') { await openCustomerProfile(); return; }
  if (view === 'orders') {
    if (!user) {
      showNotice('No orders yet', 'Place an order first on this device. Your guest order history will be available here.');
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
  $('customerAuthForm').addEventListener('submit', customerAuthSubmit);
  $('adminAddShopForm')?.addEventListener('submit',createAdminShop);$('saveStoreSettings')?.addEventListener('click',saveStoreSettings);
  $('customerLoginButton').addEventListener('click', handleAccount);
  $('profileButton').addEventListener('click', openCustomerProfile);
  $('closeProfile').addEventListener('click', () => switchView('home'));
  document.querySelectorAll('[data-account-action]').forEach(button=>button.addEventListener('click',()=>{
    const target={orders:'accountOrdersContent',addresses:'accountAddressesContent',settings:'accountSettingsContent'}[button.dataset.accountAction];
    ['accountOrdersContent','accountAddressesContent','accountSettingsContent'].forEach(id=>$(id).classList.add('hidden'));
    $(target).classList.remove('hidden');
    $(target).scrollIntoView({behavior:'smooth',block:'nearest'});
  }));
  document.querySelectorAll('[data-account-close]').forEach(button=>button.addEventListener('click',()=>button.closest('.account-subcontent').classList.add('hidden')));
  $('accountGoCheckout')?.addEventListener('click',()=>$('checkoutButton')?.click());
  $('profileAccountAction').addEventListener('click', () => openCustomerAuth());
  $('profileSignOut').addEventListener('click', async () => { await db.auth.signOut({scope:'local'}); await refreshSession(); await openCustomerProfile(); });
  $('customerAuthMode').addEventListener('click', () => setCustomerAuthMode(customerAuthMode==='login'?'signup':'login'));
  $('shopOwnerMode').addEventListener('click', () => setCustomerAuthMode('shop_signup'));
  $('openShopDirectory').addEventListener('click', openShopDirectory);
  $('shopPageBack').addEventListener('click', () => switchView('home'));
  $('shopDetailBack').addEventListener('click', () => switchView('shops'));
  $('shopHeaderSearch')?.addEventListener('click',()=>{$('shopProductSearchWrap').classList.toggle('hidden');if(!$('shopProductSearchWrap').classList.contains('hidden'))$('shopProductSearch').focus();});
  $('shopProductSearchButton')?.addEventListener('click',()=>{$('shopProductSearchWrap').classList.toggle('hidden');if(!$('shopProductSearchWrap').classList.contains('hidden'))$('shopProductSearch').focus();});
  $('shopProductFilterButton')?.addEventListener('click',()=>{$('shopCategoryTabs').scrollIntoView({behavior:'smooth',block:'nearest'});});
  $('shopProductSearch')?.addEventListener('input',()=>renderProducts('shopProductGrid','shopProductCount','shopEmptyState'));
  $('shopFavouritesButton')?.addEventListener('click',()=>showNotice('Favourites','Tap the heart on a product to mark it as a favourite.'));
  $('shopShareButton')?.addEventListener('click',async()=>{try{await navigator.share({title:'Liliya Mart',url:location.href});}catch(error){if(error.name!=='AbortError')showNotice('Share this shop','Copy this page link from your browser.');}});
  $('shopProductGrid')?.addEventListener('click',event=>{const heart=event.target.closest('[data-shop-favourite]');if(!heart)return;event.preventDefault();event.stopPropagation();heart.classList.toggle('active');heart.textContent=heart.classList.contains('active')?'♥':'♡';try{const ids=JSON.parse(localStorage.getItem('liliya_shop_favourites')||'[]'),id=heart.dataset.shopFavourite;localStorage.setItem('liliya_shop_favourites',JSON.stringify(heart.classList.contains('active')?[...new Set([...ids,id])]:ids.filter(x=>x!==id)));}catch(error){}});

  $('ownerAddProduct')?.addEventListener('click', () => editProduct(null));
  $('ownerPortalClose').addEventListener('click', () => $('ownerPortalDialog').close());
  $('checkoutForm').addEventListener('submit', submitManualOrder);
  $('submitProductRequest')?.addEventListener('click',submitProductRequest);
  $('checkoutDialog').querySelector('.close-button').addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    closeDialog('checkoutDialog');
  });
  $('checkoutDialog').addEventListener('cancel', event => {
    event.preventDefault();
    closeDialog('checkoutDialog');
  });
  $('editForm').addEventListener('submit', saveEditor);
  $('addBannerButton')?.addEventListener('click', () => openBannerEditor());
  $('addDiscountButton')?.addEventListener('click', () => openDiscountEditor());
  $('bannerForm')?.addEventListener('submit', saveBanner);
  $('discountForm')?.addEventListener('submit', saveDiscount);
  // Banner save is handled by a document-level listener below so an earlier
  // optional admin-panel binding cannot prevent this control from working.
  $('saveDiscountButton')?.addEventListener('click', async () => {
    const form=$('discountForm');if(!form.reportValidity())return;
    const button=$('saveDiscountButton');if(button.disabled)return;
    await saveDiscount({preventDefault(){}});
  });
  $('bannerImageFile')?.addEventListener('change', previewBannerImage);
  $('bannerLinkType')?.addEventListener('change', () => fillPromotionTarget('banner'));
  $('discountLinkType')?.addEventListener('change', () => fillPromotionTarget('discount'));
  $('bannerLinkSelect')?.addEventListener('change', e => { $('bannerLinkTarget').value=e.target.value; });
  $('discountLinkSelect')?.addEventListener('change', e => { $('discountLinkTarget').value=e.target.value; });
  $('discountScope')?.addEventListener('change', fillDiscountScopeTarget);
  document.querySelectorAll('[data-close-dialog]').forEach(b => b.addEventListener('click', () => closeDialog(b.dataset.closeDialog)));
  $('checkoutButton').addEventListener('click', openCheckout);
  $('detailAddButton').addEventListener('click', () => { if (!selectedDetailProduct) return; const cfg=builderConfigFor(selectedDetailProduct);if(cfg){const values=builderSelectionValues(),combo=matchingBuilderCombination(selectedDetailProduct,values);if(!combo){showNotice('Combination unavailable','This combination has no price set by the admin.');return;}const customization=Object.fromEntries(cfg.option_groups.map((g,i)=>[g.name,values[i]]));addToCart(selectedDetailProduct.id,selectedDetailQuantity,customization,Number(combo.price));}else if(isVegetableProduct(selectedDetailProduct)){const q=vegPriceQuote(selectedDetailProduct,Math.round(selectedDetailQuantity*1000));if(!q){showNotice('Price unavailable','The admin has not entered today\'s price.');return;}addToCart(selectedDetailProduct.id,selectedDetailQuantity,null,q.unitPricePerKg);}else addToCart(selectedDetailProduct.id,selectedDetailQuantity); });
  $('detailBackButton').addEventListener('click', () => switchView('home'));
  $('useCurrentLocation').addEventListener('click', useCurrentLocation);
  $('deliveryVillage').addEventListener('change', () => { selectedDeliveryCoords = null; calculateDelivery(); });
  $('deliveryVillage').addEventListener('blur', () => calculateDelivery());
  $('deliveryAddress').addEventListener('input', () => { selectedDeliveryCoords = null; deliveryQuoteReady = false; deliveryFee = 0; renderDeliveryTotals(); });
  $('deliveryAddress').addEventListener('blur', () => calculateDelivery());
  $('languageToggle').addEventListener('click', () => setLanguage(language === 'en' ? 'gu' : 'en'));
  $('searchInput').addEventListener('input', () => { renderProducts(); resizeActiveView(); });
  $('productSort')?.addEventListener('change', e => { productSort=e.target.value;renderProducts();resizeActiveView(); });
  $('homeNav').addEventListener('click', () => navigateToView('home'));
  $('localShopNav').addEventListener('click', () => navigateToView('shops'));
  $('cartNav').addEventListener('click', () => navigateToView('cart'));
  $('ordersNav').addEventListener('click', () => navigateToView('orders'));
  $('accountNav')?.addEventListener('click', () => navigateToView('profile'));
  $('adminNav').addEventListener('click', () => navigateToView('admin'));
  $('closeOrders').addEventListener('click', () => switchView('home'));
  $('closeAdmin').addEventListener('click', () => switchView('home'));
  $('addProduct').addEventListener('click', () => editProduct(null));
  $('adminProductSearch')?.addEventListener('input',renderAdminProductRows);
  $('adminProductCategoryFilter')?.addEventListener('change',renderAdminProductRows);
  $('addMavaProduct')?.addEventListener('click',()=>{const cat=categories.find(c=>/pan\s*&\s*mava|પાન અને માવા/i.test(c.name||''));if(!cat){showNotice('Category missing','Create the Pan & Mava category first.');return;}editProduct(null,cat.id,'Mava');$('pCustomBuilderEnabled').checked=true;});
  $('quickAddProduct')?.addEventListener('click', () => editProduct(null));
  $('quickManageOrders')?.addEventListener('click', () => document.querySelector('[data-tab="adminOrders"]')?.click());
  $('quickAddBanner')?.addEventListener('click', () => openBannerEditor());
  $('quickAddDiscount')?.addEventListener('click', () => openDiscountEditor());
  $('addCategory').addEventListener('click', () => editCategory(null));
  $('pCategory')?.addEventListener('change',()=>{const name=categories.find(c=>c.id===$('pCategory').value)?.name||'';if(/pan\s*&\s*mava|પાન અને માવા/i.test(name))$('pCustomBuilderEnabled').checked=true;});
  $('pImageFile').addEventListener('change', () => {
    const files=Array.from($('pImageFile').files||[]);
    const existing=productImageList($('pImagePreview').dataset.existingImages||'');
    if(files.length+existing.length>5){$('pImageFile').value='';showNotice('Maximum 5 photos','Remove some saved photos before adding more.');return;}
    const file=files[0];
    if(file){$('pImagePreview').src=URL.createObjectURL(file);$('pImagePreview').classList.remove('hidden');}
    const previewUrls=[...existing,...files.map(f=>URL.createObjectURL(f))];
    $('pImagePreviewList').innerHTML=previewUrls.map((url,i)=>`<div class="admin-photo-thumb"><img src="${safe(url)}" alt="Product photo ${i+1}"><span>${i+1}</span></div>`).join('');
    $('pImageCount').textContent=`${existing.length+files.length} of 5 photos selected`;
  });
  $('adminCustomerSearch').addEventListener('input', () => loadAdminCustomers());
  $('manageCustomersFromDashboard').addEventListener('click', () => openCustomerManagement(null));

  // Page changes happen only through navigation controls, never touch swipes.
  // Dialog close buttons use native close() actions directly.
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', async () => {
    document.querySelectorAll('[data-tab]').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    document.querySelectorAll('.admin-tab').forEach(x => x.classList.add('hidden'));
    $(b.dataset.tab).classList.remove('hidden');

    if (b.dataset.tab === 'adminDashboard') await loadAdminDashboard();
    if (b.dataset.tab === 'adminVegetablePrices') await loadAdminVegetablePrices();
    if (b.dataset.tab === 'adminCustomers') await loadAdminCustomers();
    if (b.dataset.tab === 'adminOrders') await loadAdminOrders();
    if (b.dataset.tab === 'adminProductRequests') await loadAdminProductRequests();
    if (b.dataset.tab === 'adminShops') await loadAdminShops();
    if (b.dataset.tab === 'adminPromotions') await loadAdminPromotions();
    resizeActiveView();
  }));
  db.auth.onAuthStateChange(async () => { await refreshSession(); startLiliyaLiveSync(); });
}

// ==========================================
 // LIVE STORE SYNC
 // Updates open pages from Supabase without a manual refresh.
 // ==========================================
 let liliyaLiveChannel = null;
 let liveSyncTimer = null;
 let liveSyncPending = new Set();
 let liveSyncStatus = 'connecting';

 function setLiveSyncStatus(status) {
   liveSyncStatus = status;
   const el = $('loadStatus');
   if (!el) return;
   if (status === 'connected') el.textContent = '● Live';
   else if (status === 'connecting') el.textContent = 'Connecting…';
   else if (status === 'offline') el.textContent = 'Offline • reconnecting';
   else el.textContent = 'Live sync reconnecting…';
 }

 function queueLiveRefresh(table) {
   liveSyncPending.add(table);
   clearTimeout(liveSyncTimer);
   liveSyncTimer = setTimeout(async () => {
     const changed = new Set(liveSyncPending);
     liveSyncPending.clear();
     try {
       if(changed.has('product_requests')){if(profile?.is_admin)await loadAdminProductRequests();if(user)await loadMyProductRequests();}
       if (changed.has('products') || changed.has('categories') || changed.has('shops') || changed.has('vegetable_daily_prices')) {
         await loadStore();
         if (activeView === 'shopdetail') {
           renderProducts('shopProductGrid', 'shopProductCount', 'shopEmptyState');
         }
         if (profile?.is_admin) {
           if (changed.has('products') && activeAdminTab() === 'adminProducts') await loadAdminProducts();
           if ((changed.has('products') || changed.has('vegetable_daily_prices')) && activeAdminTab() === 'adminVegetablePrices') await loadAdminVegetablePrices();
           if (changed.has('categories') && activeAdminTab() === 'adminCategories') await loadAdminCategories();
           if (changed.has('shops') && activeAdminTab() === 'adminShops') await loadAdminShops();
           if (changed.has('products') || changed.has('shops')) await loadAdminDashboard();
         }
         if (ownerShop && (changed.has('products') || changed.has('vegetable_daily_prices'))) await loadOwnerPortal(false);
       }
       if (changed.has('promotional_banners') || changed.has('discount_campaigns')) { await loadLivePromotions(); if(profile?.is_admin && activeView==='admin' && activeAdminTab()==='adminPromotions') await loadAdminPromotions(); }
       if (changed.has('orders') || changed.has('order_items')) {
         if (profile?.is_admin) {
           if (activeView === 'admin') {
             const tab = activeAdminTab();
             if (tab === 'adminOrders') await loadAdminOrders();
             if (tab === 'adminDashboard') await loadAdminDashboard();
           }
         } else if (user) {
           if (activeView === 'orders') await loadMyOrders();
           if (activeView === 'profile') await openCustomerProfile();
         }
       }
     } catch (error) {
       console.error('Live update failed:', error);
     }
   }, 350);
 }

 function activeAdminTab() {
   return document.querySelector('.admin-tab:not(.hidden)')?.id || 'adminDashboard';
 }

 function startLiliyaLiveSync() {
   if (liliyaLiveChannel) {
     db.removeChannel(liliyaLiveChannel);
     liliyaLiveChannel = null;
   }
   const channel = db.channel('liliya-mart-live-sync')
     .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => queueLiveRefresh('products'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => queueLiveRefresh('categories'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'shops' }, () => queueLiveRefresh('shops'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'vegetable_daily_prices' }, () => queueLiveRefresh('vegetable_daily_prices'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'promotional_banners' }, () => queueLiveRefresh('promotional_banners'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'discount_campaigns' }, () => queueLiveRefresh('discount_campaigns'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'product_requests' }, () => queueLiveRefresh('product_requests'))
     .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, payload => {
       const row = payload.new || payload.old || {};
       if (profile?.is_admin || (user && row.user_id === user.id)) queueLiveRefresh('orders');
     })
     .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => {
       if (profile?.is_admin || user) queueLiveRefresh('order_items');
     })
     .subscribe(status => {
       if (status === 'SUBSCRIBED') setLiveSyncStatus('connected');
       else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setLiveSyncStatus('retrying');
       else if (status === 'CLOSED') setLiveSyncStatus(navigator.onLine ? 'retrying' : 'offline');
     });
   liliyaLiveChannel = channel;
 }

 window.addEventListener('online', () => {
   setLiveSyncStatus('connecting');
   startLiliyaLiveSync();
 });
 window.addEventListener('offline', () => setLiveSyncStatus('offline'));

async function initStore() {
  $('year').textContent = new Date().getFullYear();
  // Restore the last page after refresh instead of forcing every visit back to Home.
  const savedView = readLastViewState();
  activeView = 'home';
  $('viewTrack').style.transition = 'none';
  $('viewTrack').style.transform = 'translate3d(0,0,0)';
  await switchView('home');
  requestAnimationFrame(() => { $('viewTrack').style.transition = ''; });
  renderCart();
  bindEvents();
  await refreshSession();
  if(user && !profile?.is_admin) await loadOwnerPortal(false);
  await loadStore();
  await loadMyProductRequests();
  if(ownerShop) await loadOwnerPortal(false);
  setInterval(()=>{renderProducts();},60000);
  startLiliyaLiveSync();
  // Restore only after products, shops and the login session have loaded.
  try {
    await restoreLastView(savedView);
    requestAnimationFrame(() => {
      window.scrollTo({top: Number(savedView.scrollY) || 0, behavior:'instant'});
    });
  } catch (error) {
    console.error('Could not restore last page:', error);
    await switchView('home');
  }
}


document.addEventListener('click', async event => {
 const button=event.target.closest('#saveBannerButton');
 if(!button)return;
 event.preventDefault();
 event.stopImmediatePropagation();
 const form=document.getElementById('bannerForm');
 const message=document.getElementById('bannerFormMessage');
 if(!form||!message){alert('Banner form is not available. Please refresh the page.');return;}
 if(button.disabled)return;
 if(!form.checkValidity()){
  form.reportValidity();
  message.textContent='Please complete the required fields above before saving.';
  return;
 }
 try{
  await saveBanner({preventDefault(){}});
 }catch(error){
  console.error('Banner button handler failed:',error);
  message.textContent=error?.message||'Banner save failed unexpectedly.';
  alert(message.textContent);
 }
},true);

window.addEventListener('pagehide', saveCurrentViewState);
document.addEventListener('DOMContentLoaded', initStore);