/**
 * Idempotent demo data seeder for Restaurant POS API.
 * Populates multiple realistic records across every sidebar module.
 *
 * Usage:
 *   node scripts/seed-demo-data.mjs
 *   API_BASE=http://localhost:3000/api/v1 node scripts/seed-demo-data.mjs
 */

const API = (process.env.API_BASE || 'https://petpooja-pos-api.vercel.app/api/v1').replace(/\/$/, '');
const IDENTIFIER = process.env.SEED_IDENTIFIER || 'admin@restaurant-pos.dev';
const PASSWORD = process.env.SEED_PASSWORD || 'SuperAdmin@123';

async function loginAndGetToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: IDENTIFIER, password: PASSWORD }),
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json();
  if (!res.ok || !json?.data?.accessToken) {
    throw new Error(`Login failed (${res.status}): ${JSON.stringify(json)}`);
  }
  return json.data.accessToken;
}

async function request(method, path, body, tokenRef) {
  const headers = { 'Content-Type': 'application/json' };
  if (tokenRef?.value) headers.Authorization = `Bearer ${tokenRef.value}`;

  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(25000),
    });
    if (res.status === 401 && tokenRef && path !== '/auth/login') {
      tokenRef.value = await loginAndGetToken();
      headers.Authorization = `Bearer ${tokenRef.value}`;
      res = await fetch(`${API}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(25000),
      });
    }
  } catch (err) {
    console.warn(`WARN FETCH [${method} ${path}]: ${err instanceof Error ? err.message : String(err)}`);
    return {
      ok: false,
      status: 0,
      data: null,
      raw: { message: err instanceof Error ? err.message : String(err) },
    };
  }

  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { message: text };
  }

  return {
    ok: res.ok,
    status: res.status,
    data: json.data ?? json,
    raw: json,
  };
}

function asList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  return [];
}

async function ensureItem(existing, matchFn, createFn, label) {
  const found = existing.find(matchFn);
  if (found) return found;
  const res = await createFn();
  if (!res.ok) {
    console.warn(`WARN [${label}] ${res.status}: ${res.raw?.message || ''} ${JSON.stringify(res.raw?.details || '')}`);
    return null;
  }
  return res.data;
}

async function main() {
  console.log(`Seeding Restaurant POS via ${API} ...`);

  const tokenRef = { value: await loginAndGetToken() };

  const get = (p) => request('GET', p, undefined, tokenRef);
  const post = (p, b) => request('POST', p, b, tokenRef);
  const patch = (p, b) => request('PATCH', p, b, tokenRef);

  console.log('-> Login OK. Seeding businesses, outlets, tables, kitchen stations...');
  // 1. Platform Subscription Plans
  let plans = asList((await get('/platform/subscription-plans')).data);
  for (const plan of [
    {
      name: 'Starter Single Outlet',
      code: 'STARTER_MONTHLY',
      description: 'Core POS billing, KDS and digital receipts for single outlets',
      maxOutlets: 2,
      maxUsers: 10,
      features: { pos: true, kds: true, basicReports: true },
      monthlyPrice: '999.00',
      annualPrice: '9990.00',
    },
    {
      name: 'Pro Multi-Outlet Suite',
      code: 'PRO_MULTI_OUTLET',
      description: 'Full suite with Inventory, CRM, Aggregators and Multi-Outlet Analytics',
      maxOutlets: 15,
      maxUsers: 100,
      features: { pos: true, kds: true, inventory: true, crm: true, rollup: true },
      monthlyPrice: '2499.00',
      annualPrice: '24990.00',
    },
  ]) {
    await ensureItem(plans, (x) => x.code === plan.code, () => post('/platform/subscription-plans', plan), `Plan ${plan.code}`);
  }
  plans = asList((await get('/platform/subscription-plans')).data);

  // 2. Businesses (multiple)
  let businesses = asList((await get('/businesses')).data);
  const businessSpecs = [
    {
      businessName: 'Spice Garden Hospitality',
      legalName: 'Spice Garden Hospitality Pvt Ltd',
      businessCode: 'SPICE01',
      businessType: 'FINE_DINING',
      email: 'ops@spicegarden.in',
      phone: '+912240102030',
    },
    {
      businessName: 'Royal Tandoor Kitchens',
      legalName: 'Royal Tandoor Foods LLP',
      businessCode: 'ROYAL01',
      businessType: 'CASUAL_DINING',
      email: 'hello@royaltandoor.in',
      phone: '+911145009988',
    },
    {
      businessName: 'Brew & Bistro Cafe',
      legalName: 'Brew & Bistro Roasters Pvt Ltd',
      businessCode: 'BREW01',
      businessType: 'CAFE',
      email: 'care@brewbistro.in',
      phone: '+918041234567',
    },
  ];
  for (const spec of businessSpecs) {
    const created = await ensureItem(
      businesses,
      (b) => b.businessCode === spec.businessCode || b.businessName === spec.businessName,
      () => post('/businesses', spec),
      `Business ${spec.businessCode}`,
    );
    if (created && !businesses.some((b) => b.id === created.id)) {
      businesses.push(created);
    }
  }
  businesses = asList((await get('/businesses')).data);
  const primaryBiz = businesses.find((b) => b.businessCode === 'SPICE01') || businesses[0];
  const secondaryBiz = businesses.find((b) => b.businessCode === 'ROYAL01') || businesses[1] || primaryBiz;
  const thirdBiz = businesses.find((b) => b.businessCode === 'BREW01') || businesses[2] || primaryBiz;

  // 3. Outlets (multiple per business)
  const ensureOutletsForBiz = async (biz, specs) => {
    let existing = asList((await get(`/businesses/${biz.id}/outlets`)).data);
    for (const s of specs) {
      await ensureItem(
        existing,
        (o) => o.outletCode === s.outletCode || o.outletName === s.outletName,
        () => post(`/businesses/${biz.id}/outlets`, s),
        `Outlet ${s.outletCode}`,
      );
    }
    return asList((await get(`/businesses/${biz.id}/outlets`)).data);
  };

  const primaryOutlets = await ensureOutletsForBiz(primaryBiz, [
    { outletName: 'Spice Garden Flagship', outletCode: 'SGMUM', address: 'Colaba Causeway, Mumbai', phone: '+912222841100', email: 'flagship@spicegarden.in', timezone: 'Asia/Kolkata' },
    { outletName: 'Spice Garden Express', outletCode: 'SGEXP', address: 'Bandra West, Linking Road, Mumbai', phone: '+912226401122', email: 'express@spicegarden.in', timezone: 'Asia/Kolkata' },
    { outletName: 'Spice Garden BKC', outletCode: 'SGBKC', address: 'G Block BKC, Mumbai', phone: '+912226539900', email: 'bkc@spicegarden.in', timezone: 'Asia/Kolkata' },
  ]);
  const secondaryOutlets = await ensureOutletsForBiz(secondaryBiz, [
    { outletName: 'Royal Tandoor Connaught', outletCode: 'RTCP01', address: 'Connaught Place, New Delhi', phone: '+911145001122', email: 'cp@royaltandoor.in', timezone: 'Asia/Kolkata' },
  ]);
  const thirdOutlets = await ensureOutletsForBiz(thirdBiz, [
    { outletName: 'Brew & Bistro Indiranagar', outletCode: 'BBBLR1', address: '100 Feet Road, Bengaluru', phone: '+918041239900', email: 'blr@brewbistro.in', timezone: 'Asia/Kolkata' },
  ]);

  const flagshipOutlet = primaryOutlets.find((o) => o.outletCode === 'SGMUM') || primaryOutlets[0];
  const expressOutlet = primaryOutlets.find((o) => o.outletCode === 'SGEXP') || primaryOutlets[1] || flagshipOutlet;
  const bkcOutlet = primaryOutlets.find((o) => o.outletCode === 'SGBKC') || primaryOutlets[2] || expressOutlet;
  const allSeedOutlets = [...primaryOutlets, ...secondaryOutlets, ...thirdOutlets];

  // 4. Kitchen Stations, Floor Sections & Tables across outlets
  for (const outlet of primaryOutlets) {
    let stations = asList((await get(`/outlets/${outlet.id}/kitchen/stations`)).data);
    for (const st of [
      { name: 'Hot Kitchen', code: 'HOT', sortOrder: 1 },
      { name: 'Tandoor', code: 'TANDOOR', sortOrder: 2 },
      { name: 'Beverages & Bar', code: 'BAR', sortOrder: 3 },
      { name: 'Desserts & Cold Prep', code: 'DESSERT', sortOrder: 4 },
    ]) {
      await ensureItem(stations, (x) => x.code === st.code, () => post(`/outlets/${outlet.id}/kitchen/stations`, st), `Station ${st.code}`);
    }

    let sections = asList((await get(`/outlets/${outlet.id}/sections`)).data);
    for (const sec of [
      { name: 'Main Hall', sortOrder: 1 },
      { name: 'Rooftop Patio', sortOrder: 2 },
      { name: 'VIP Lounge', sortOrder: 3 },
    ]) {
      const created = await ensureItem(sections, (x) => x.name === sec.name, () => post(`/outlets/${outlet.id}/sections`, sec), `Section ${sec.name}`);
      if (created && !sections.some((x) => x.id === created.id)) sections.push(created);
    }
    sections = asList((await get(`/outlets/${outlet.id}/sections`)).data);

    let tables = asList((await get(`/outlets/${outlet.id}/tables`)).data);
    const sec1 = sections[0];
    const sec2 = sections[1] || sec1;
    const sec3 = sections[2] || sec1;
    const tableSpecs = [
      sec1 && { sectionId: sec1.id, tableNumber: 'T1', displayName: 'Table 1 (Window)', capacity: 4 },
      sec1 && { sectionId: sec1.id, tableNumber: 'T2', displayName: 'Table 2 (Center)', capacity: 4 },
      sec1 && { sectionId: sec1.id, tableNumber: 'T3', displayName: 'Table 3 (Family)', capacity: 6 },
      sec2 && { sectionId: sec2.id, tableNumber: 'R1', displayName: 'Rooftop 1', capacity: 4 },
      sec2 && { sectionId: sec2.id, tableNumber: 'R2', displayName: 'Rooftop 2', capacity: 6 },
      sec3 && { sectionId: sec3.id, tableNumber: 'V1', displayName: 'VIP Booth 1', capacity: 8 },
    ].filter(Boolean);
    for (const t of tableSpecs) {
      await ensureItem(tables, (x) => x.tableNumber === t.tableNumber, () => post(`/outlets/${outlet.id}/tables`, t), `Table ${t.tableNumber}`);
    }
  }

  // 5. Menu Studio (Categories, Items, Modifier Groups, Combos) for primaryBiz
  let categories = asList((await get(`/menu/categories?businessId=${primaryBiz.id}`)).data);
  const catSpecs = [
    { name: 'Starters', description: 'Tandoori & crispy appetizers', sortOrder: 1 },
    { name: 'Main Course', description: 'Signature Indian curries', sortOrder: 2 },
    { name: 'Breads & Rice', description: 'Artisanal naans and biryanis', sortOrder: 3 },
    { name: 'Desserts', description: 'Traditional sweets & ice creams', sortOrder: 4 },
    { name: 'Beverages', description: 'Artisan chai, coffee & coolers', sortOrder: 5 },
  ];
  for (const c of catSpecs) {
    const res = await ensureItem(
      categories,
      (x) => x.name === c.name,
      () => post('/menu/categories', { businessId: primaryBiz.id, ...c }),
      `Category ${c.name}`,
    );
    if (res && !categories.some((x) => x.id === res.id)) categories.push(res);
  }
  categories = asList((await get(`/menu/categories?businessId=${primaryBiz.id}`)).data);
  const catByName = (name) => categories.find((c) => c.name === name)?.id || categories[0]?.id;

  let menuItems = asList((await get(`/menu/items?businessId=${primaryBiz.id}&limit=50`)).data);
  const itemSpecs = [
    { cat: 'Starters', name: 'Paneer Tikka', basePrice: '320.00', itemType: 'VEG', shortCode: 'PTK', description: 'Char-grilled marinated cottage cheese cubes' },
    { cat: 'Starters', name: 'Hara Bhara Kabab', basePrice: '280.00', itemType: 'VEG', shortCode: 'HBK', description: 'Spinach and green pea spiced patties' },
    { cat: 'Starters', name: 'Chicken Tandoori', basePrice: '420.00', itemType: 'NON_VEG', shortCode: 'CTN', description: 'Smoky clay-oven roasted half chicken' },
    { cat: 'Starters', name: 'Crispy Corn Salt & Pepper', basePrice: '240.00', itemType: 'VEG', shortCode: 'CCRN', description: 'Wok-tossed sweet corn kernels with crushed pepper' },
    { cat: 'Main Course', name: 'Paneer Tikka Masala', basePrice: '360.00', itemType: 'VEG', shortCode: 'PTM', description: 'Rich spiced tomato onion gravy with tandoori paneer' },
    { cat: 'Main Course', name: 'Butter Chicken', basePrice: '440.00', itemType: 'NON_VEG', shortCode: 'BCHK', description: 'Classic velvety makhani gravy with shredded tandoori chicken' },
    { cat: 'Main Course', name: 'Dal Makhani', basePrice: '290.00', itemType: 'VEG', shortCode: 'DALM', description: '24-hour slow-simmered black lentils with butter and cream' },
    { cat: 'Breads & Rice', name: 'Butter Garlic Naan', basePrice: '90.00', itemType: 'VEG', shortCode: 'BGN', description: 'Fluffy clay-oven naan topped with roasted garlic' },
    { cat: 'Breads & Rice', name: 'Subz Dum Biryani', basePrice: '340.00', itemType: 'VEG', shortCode: 'SDB', description: 'Fragrant basmati rice layered with vegetables and saffron' },
    { cat: 'Desserts', name: 'Hot Gulab Jamun', basePrice: '130.00', itemType: 'VEG', shortCode: 'GJAM', description: 'Warm khoya dumplings in cardamom rose syrup' },
    { cat: 'Beverages', name: 'Masala Chai', basePrice: '80.00', itemType: 'VEG', shortCode: 'CHAI', description: 'Freshly brewed ginger cardamom spiced tea' },
    { cat: 'Beverages', name: 'Cold Coffee', basePrice: '160.00', itemType: 'VEG', shortCode: 'CCOF', description: 'Chilled espresso blended with vanilla cream' },
  ];
  for (const it of itemSpecs) {
    const categoryId = catByName(it.cat);
    if (!categoryId) continue;
    await ensureItem(
      menuItems,
      (x) => x.name === it.name,
      () =>
        post('/menu/items', {
          businessId: primaryBiz.id,
          categoryId,
          name: it.name,
          basePrice: it.basePrice,
          itemType: it.itemType,
          shortCode: it.shortCode,
          description: it.description,
        }),
      `MenuItem ${it.name}`,
    );
  }
  menuItems = asList((await get(`/menu/items?businessId=${primaryBiz.id}&limit=50`)).data);

  // Modifier Groups & Combos
  let modGroups = asList((await get(`/menu/modifier-groups?businessId=${primaryBiz.id}`)).data);
  for (const mg of [
    { businessId: primaryBiz.id, name: 'Spice Level', description: 'Choose your preferred spice intensity', isMandatory: false, minSelections: 0, maxSelections: 1 },
    { businessId: primaryBiz.id, name: 'Extra Add-Ons', description: 'Optional sides and toppings', isMandatory: false, minSelections: 0, maxSelections: 3 },
  ]) {
    await ensureItem(modGroups, (x) => x.name === mg.name, () => post('/menu/modifier-groups', mg), `ModifierGroup ${mg.name}`);
  }
  modGroups = asList((await get(`/menu/modifier-groups?businessId=${primaryBiz.id}`)).data);

  let combos = asList((await get(`/menu/combos?businessId=${primaryBiz.id}`)).data);
  if (menuItems.length >= 4) {
    const ptm = menuItems.find((i) => i.name.includes('Paneer')) || menuItems[0];
    const naan = menuItems.find((i) => i.name.includes('Naan')) || menuItems[1];
    const chai = menuItems.find((i) => i.name.includes('Chai')) || menuItems[2];
    const bchk = menuItems.find((i) => i.name.includes('Butter Chicken')) || menuItems[3];
    for (const cb of [
      {
        businessId: primaryBiz.id,
        name: 'Executive Veg Feast Combo',
        description: 'Main curry paired with garlic naan and masala chai',
        comboPrice: '449.00',
        items: [
          { menuItemId: ptm.id, groupName: 'Main', quantity: 1 },
          { menuItemId: naan.id, groupName: 'Bread', quantity: 1 },
          { menuItemId: chai.id, groupName: 'Drink', quantity: 1 },
        ],
      },
      {
        businessId: primaryBiz.id,
        name: 'Royal Non-Veg Combo',
        description: 'Butter Chicken served with garlic naan and cold coffee',
        comboPrice: '599.00',
        items: [
          { menuItemId: bchk.id, groupName: 'Main', quantity: 1 },
          { menuItemId: naan.id, groupName: 'Bread', quantity: 1 },
        ],
      },
    ]) {
      await ensureItem(combos, (x) => x.name === cb.name, () => post('/menu/combos', cb), `Combo ${cb.name}`);
    }
    combos = asList((await get(`/menu/combos?businessId=${primaryBiz.id}`)).data);
  }

  console.log(`-> Menu seeded (${categories.length} cats, ${menuItems.length} items). Seeding roles, users, staff...`);
  // 6. Roles & Users & Staff Profiles
  let roles = asList((await get('/roles')).data);
  await ensureItem(
    roles,
    (r) => r.code === 'FLOOR_SUPERVISOR',
    () =>
      post('/roles', {
        code: 'FLOOR_SUPERVISOR',
        name: 'Floor Supervisor',
        description: 'Manages floor tables, reservations and guest hospitality',
        scope: 'OUTLET',
        hierarchyLevel: 50,
      }),
    'Role FLOOR_SUPERVISOR',
  );
  roles = asList((await get('/roles')).data);

  let users = asList((await get('/users?limit=50')).data);
  const managerRole = roles.find((r) => r.code === 'OUTLET_MANAGER') || roles[0];
  const cashierRole = roles.find((r) => r.code === 'CASHIER') || managerRole;
  const chefRole = roles.find((r) => r.code === 'KITCHEN_STAFF' || r.code === 'CHEF') || managerRole;
  const userSpecs = [
    { name: 'Vikram Mehta', email: 'vikram.manager@spicegarden.in', username: 'vikram.mgr', phone: '+919820110001', password: 'StaffUser@123', role: managerRole, designation: 'Outlet General Manager', dept: 'Management', code: 'EMP-001' },
    { name: 'Anjali Nair', email: 'anjali.cashier@spicegarden.in', username: 'anjali.pos', phone: '+919820110002', password: 'StaffUser@123', role: cashierRole, designation: 'Senior POS Cashier', dept: 'Billing', code: 'EMP-002' },
    { name: 'Rakesh Kapoor', email: 'rakesh.chef@spicegarden.in', username: 'rakesh.kds', phone: '+919820110003', password: 'StaffUser@123', role: chefRole, designation: 'Executive Head Chef', dept: 'Kitchen', code: 'EMP-003' },
    { name: 'Simran Kaur', email: 'simran.captain@spicegarden.in', username: 'simran.flr', phone: '+919820110004', password: 'StaffUser@123', role: cashierRole, designation: 'Floor Captain', dept: 'Floor Operations', code: 'EMP-004' },
  ];
  for (const u of userSpecs) {
    await ensureItem(
      users,
      (x) => x.email === u.email || x.username === u.username,
      () =>
        post('/users', {
          name: u.name,
          email: u.email,
          username: u.username,
          phone: u.phone,
          password: u.password,
          businessIds: [primaryBiz.id],
        }),
      `User ${u.email}`,
    );
  }
  users = asList((await get('/users?limit=50')).data);

  let staffList = asList((await get(`/outlets/${flagshipOutlet.id}/staff?limit=50`)).data);
  if (staffList.length === 0) {
    staffList = asList((await get(`/outlets/${bkcOutlet.id}/staff?limit=50`)).data);
  }
  if (staffList.length < 4) {
    for (const u of userSpecs) {
      const matchedUser = users.find((x) => x.email === u.email);
      if (!matchedUser) continue;
      await ensureItem(
        staffList,
        (s) => s.userId === matchedUser.id || s.employeeCode === u.code,
        () =>
          post(`/outlets/${flagshipOutlet.id}/staff`, {
            userId: matchedUser.id,
            employeeCode: u.code,
            designation: u.designation,
            department: u.dept,
            employmentType: 'FULL_TIME',
            joiningDate: '2026-01-15',
          }),
        `Staff ${u.code}`,
      );
    }
    staffList = asList((await get(`/outlets/${flagshipOutlet.id}/staff?limit=50`)).data);
    if (staffList.length === 0) {
      staffList = asList((await get(`/outlets/${bkcOutlet.id}/staff?limit=50`)).data);
    }
  }

  // 7. Inventory (Ingredients, Suppliers, Opening Stock, Purchase Orders)
  let ingredients = asList((await get(`/businesses/${primaryBiz.id}/ingredients?limit=50`)).data);
  for (const ing of [
    { name: 'Fresh Paneer', code: 'ING-PAN', unit: 'KG', reorderLevel: 5, reorderQty: 15, standardCost: 320 },
    { name: 'Chicken Boneless', code: 'ING-CHK', unit: 'KG', reorderLevel: 8, reorderQty: 20, standardCost: 280 },
    { name: 'Amul Butter', code: 'ING-BUT', unit: 'KG', reorderLevel: 3, reorderQty: 10, standardCost: 520 },
    { name: 'Aged Basmati Rice', code: 'ING-RICE', unit: 'KG', reorderLevel: 10, reorderQty: 30, standardCost: 140 },
    { name: 'Fresh Cooking Cream', code: 'ING-CRM', unit: 'LITRE', reorderLevel: 4, reorderQty: 12, standardCost: 240 },
    { name: 'Cold-Pressed Sunflower Oil', code: 'ING-OIL', unit: 'LITRE', reorderLevel: 10, reorderQty: 25, standardCost: 165 },
    { name: 'Arabica Coffee Beans', code: 'ING-COF', unit: 'KG', reorderLevel: 2, reorderQty: 6, standardCost: 950 },
  ]) {
    await ensureItem(ingredients, (x) => x.code === ing.code, () => post(`/businesses/${primaryBiz.id}/ingredients`, ing), `Ingredient ${ing.code}`);
  }
  ingredients = asList((await get(`/businesses/${primaryBiz.id}/ingredients?limit=50`)).data);

  let suppliers = asList((await get(`/businesses/${primaryBiz.id}/suppliers?limit=50`)).data);
  for (const sup of [
    { name: 'FreshFarm Dairy & Agro', code: 'SUP-DAIRY', contactName: 'Ramesh Patel', email: 'orders@freshfarm.in', phone: '+919819011223', gstin: '27AAACF1234A1Z5', paymentTerms: 'NET_15' },
    { name: 'Metro Wholesale Kitchen', code: 'SUP-METRO', contactName: 'Suresh Iyer', email: 'b2b@metrokitchen.in', phone: '+919819099887', gstin: '27AAACM5678B1Z2', paymentTerms: 'NET_30' },
    { name: 'SpiceRoute Dry Goods & Coffee', code: 'SUP-SPICE', contactName: 'Nitin Joshi', email: 'supply@spiceroute.in', phone: '+919819055443', gstin: '27AAACS9012C1Z8', paymentTerms: 'NET_15' },
  ]) {
    await ensureItem(suppliers, (x) => x.code === sup.code, () => post(`/businesses/${primaryBiz.id}/suppliers`, sup), `Supplier ${sup.code}`);
  }
  suppliers = asList((await get(`/businesses/${primaryBiz.id}/suppliers?limit=50`)).data);

  for (const outlet of [flagshipOutlet, expressOutlet, bkcOutlet]) {
    const stock = asList((await get(`/outlets/${outlet.id}/stock?limit=50`)).data);
    if (stock.length < ingredients.length) {
      for (const ing of ingredients) {
        if (!stock.some((s) => s.ingredientId === ing.id)) {
          await post(`/outlets/${outlet.id}/stock/adjust`, {
            ingredientId: ing.id,
            movementType: 'OPENING',
            qty: 25,
            notes: `Opening stock for ${outlet.outletCode}`,
          });
        }
      }
    }
  }

  let purchaseOrders = asList((await get(`/outlets/${flagshipOutlet.id}/purchase-orders?limit=20`)).data);
  if (purchaseOrders.length < 2 && suppliers.length >= 2 && ingredients.length >= 4) {
    await post(`/outlets/${flagshipOutlet.id}/purchase-orders`, {
      supplierId: suppliers[0].id,
      expectedDate: '2026-12-10T00:00:00.000Z',
      notes: 'Weekly dairy & paneer restock PO',
      items: [
        { ingredientId: ingredients[0].id, orderedQty: 15, unit: ingredients[0].unit, unitCost: 315 },
        { ingredientId: ingredients[2].id, orderedQty: 8, unit: ingredients[2].unit, unitCost: 510 },
      ],
    });
    await post(`/outlets/${flagshipOutlet.id}/purchase-orders`, {
      supplierId: suppliers[1].id,
      expectedDate: '2026-12-12T00:00:00.000Z',
      notes: 'Grains & cooking oil bulk purchase',
      items: [
        { ingredientId: ingredients[3].id, orderedQty: 40, unit: ingredients[3].unit, unitCost: 135 },
        { ingredientId: ingredients[5]?.id || ingredients[1].id, orderedQty: 20, unit: (ingredients[5] || ingredients[1]).unit, unitCost: 160 },
      ],
    });
    purchaseOrders = asList((await get(`/outlets/${flagshipOutlet.id}/purchase-orders?limit=20`)).data);
  }

  console.log(`-> Inventory (${ingredients.length} ingredients, ${suppliers.length} suppliers). Seeding expenses & CRM...`);
  // 8. Expenses across Flagship & Express
  let expCats = asList((await get(`/businesses/${primaryBiz.id}/expense-categories`)).data);
  for (const ec of [
    { name: 'Raw Materials', code: 'RAW_MAT' },
    { name: 'Utilities & Gas', code: 'UTILITIES' },
    { name: 'Packaging & Supplies', code: 'PACKAGING' },
    { name: 'Kitchen Maintenance', code: 'MAINTENANCE' },
  ]) {
    await ensureItem(expCats, (x) => x.code === ec.code, () => post(`/businesses/${primaryBiz.id}/expense-categories`, ec), `ExpenseCat ${ec.code}`);
  }
  expCats = asList((await get(`/businesses/${primaryBiz.id}/expense-categories`)).data);

  for (const outlet of [flagshipOutlet, expressOutlet, bkcOutlet]) {
    const existingExp = asList((await get(`/outlets/${outlet.id}/expenses?limit=20`)).data);
    if (existingExp.length < 3 && expCats.length >= 2) {
      const expenseSamples = [
        { categoryId: expCats[0].id, amount: '2450.00', paymentMethod: 'UPI', vendorName: 'FreshFarm Dairy', invoiceRef: `EXP-${outlet.outletCode}-01`, notes: 'Daily paneer & farm vegetables' },
        { categoryId: expCats[1].id, amount: '1850.00', paymentMethod: 'CASH', vendorName: 'HP Commercial Gas', invoiceRef: `EXP-${outlet.outletCode}-02`, notes: 'Commercial LPG cylinder refill' },
        { categoryId: expCats[2]?.id || expCats[0].id, amount: '920.00', paymentMethod: 'CARD', vendorName: 'PackRight Containers', invoiceRef: `EXP-${outlet.outletCode}-03`, notes: 'Eco-friendly takeaway containers' },
        { categoryId: expCats[3]?.id || expCats[1].id, amount: '1350.00', paymentMethod: 'UPI', vendorName: 'CoolTech Services', invoiceRef: `EXP-${outlet.outletCode}-04`, notes: 'Chiller compressor preventive check' },
      ];
      for (const e of expenseSamples) {
        if (!existingExp.some((x) => x.invoiceRef === e.invoiceRef)) {
          await post(`/outlets/${outlet.id}/expenses`, e);
        }
      }
    }
  }

  // 9. CRM (Customers, Coupons, Loyalty Tiers, Tags, Campaigns, Feedback)
  let customers = asList((await get(`/businesses/${primaryBiz.id}/customers?limit=50`)).data);
  for (const c of [
    { name: 'Aarav Sharma', phone: '+919820011223', email: 'aarav.sharma@example.com', notes: 'Prefers window table' },
    { name: 'Priya Patel', phone: '+919820044556', email: 'priya.patel@example.com', notes: 'Vegetarian only' },
    { name: 'Rohan Verma', phone: '+919820077889', email: 'rohan.verma@example.com', notes: 'Weekend regular diner' },
    { name: 'Sneha Nair', phone: '+919820033445', email: 'sneha.nair@example.com', notes: 'Corporate lunch orders' },
    { name: 'Kabir Malhotra', phone: '+919820066778', email: 'kabir.m@example.com', notes: 'Likes spicy tandoor dishes' },
    { name: 'Meera Iyer', phone: '+919820088990', email: 'meera.iyer@example.com', notes: 'Birthday in December' },
  ]) {
    await ensureItem(customers, (x) => x.phone === c.phone, () => post(`/businesses/${primaryBiz.id}/customers`, c), `Customer ${c.name}`);
  }
  customers = asList((await get(`/businesses/${primaryBiz.id}/customers?limit=50`)).data);

  let coupons = asList((await get(`/businesses/${primaryBiz.id}/coupons?limit=50`)).data);
  for (const cp of [
    { code: 'WELCOME10', name: 'Welcome 10% Off', couponType: 'PERCENTAGE', discountValue: '10.00', minimumOrderAmount: '300.00', maximumDiscountAmount: '150.00', validFrom: '2026-12-01T00:00:00.000Z', validTo: '2027-12-31T23:59:59.000Z' },
    { code: 'FLAT100', name: 'Flat Rs 100 Off', couponType: 'FLAT_AMOUNT', discountValue: '100.00', minimumOrderAmount: '700.00', validFrom: '2026-12-01T00:00:00.000Z', validTo: '2027-12-31T23:59:59.000Z' },
    { code: 'WEEKEND15', name: 'Weekend Special 15% Off', couponType: 'PERCENTAGE', discountValue: '15.00', minimumOrderAmount: '600.00', maximumDiscountAmount: '250.00', validFrom: '2026-12-01T00:00:00.000Z', validTo: '2027-12-31T23:59:59.000Z' },
    { code: 'FLAT200', name: 'Family Feast Rs 200 Off', couponType: 'FLAT_AMOUNT', discountValue: '200.00', minimumOrderAmount: '1500.00', validFrom: '2026-12-01T00:00:00.000Z', validTo: '2027-12-31T23:59:59.000Z' },
  ]) {
    await ensureItem(coupons, (x) => x.code === cp.code, () => post(`/businesses/${primaryBiz.id}/coupons`, cp), `Coupon ${cp.code}`);
  }
  coupons = asList((await get(`/businesses/${primaryBiz.id}/coupons?limit=50`)).data);

  let tiers = asList((await get(`/businesses/${primaryBiz.id}/loyalty/tiers`)).data);
  for (const t of [
    { name: 'Silver', minimumPoints: '0.00', multiplier: '1.00', isDefault: true },
    { name: 'Gold', minimumPoints: '500.00', multiplier: '1.50', isDefault: false },
    { name: 'Platinum', minimumPoints: '1500.00', multiplier: '2.00', isDefault: false },
  ]) {
    await ensureItem(tiers, (x) => x.name === t.name, () => post(`/businesses/${primaryBiz.id}/loyalty/tiers`, t), `Tier ${t.name}`);
  }

  let tags = asList((await get(`/businesses/${primaryBiz.id}/customer-tags`)).data);
  for (const tg of [
    { name: 'VIP Diner', color: '#E11D48', discountPercent: '10.00', description: 'High-frequency loyal guests' },
    { name: 'Corporate', color: '#2563EB', discountPercent: '5.00', description: 'Corporate team lunches' },
  ]) {
    await ensureItem(tags, (x) => x.name === tg.name, () => post(`/businesses/${primaryBiz.id}/customer-tags`, tg), `Tag ${tg.name}`);
  }

  let campaigns = asList((await get(`/businesses/${primaryBiz.id}/campaigns`)).data);
  if (campaigns.length < 2) {
    await post(`/businesses/${primaryBiz.id}/campaigns`, {
      name: 'Winter Tandoor Festival',
      triggerType: 'MANUAL',
      channel: 'WHATSAPP',
      messageTemplate: 'Enjoy 15% off on our Winter Tandoor Menu with code WEEKEND15!',
      couponId: coupons[2]?.id || coupons[0]?.id,
    });
    await post(`/businesses/${primaryBiz.id}/campaigns`, {
      name: 'Welcome Loyalty Bonus',
      triggerType: 'SIGNUP',
      channel: 'SMS',
      messageTemplate: 'Welcome to Spice Garden! Use WELCOME10 on your next order.',
      couponId: coupons[0]?.id,
    });
  }

  let feedbacks = asList((await get(`/outlets/${flagshipOutlet.id}/feedback?limit=20`)).data);
  if (feedbacks.length < 4 && customers.length >= 4) {
    for (const fb of [
      { customerId: customers[0].id, rating: 'FIVE', comment: 'Paneer Tikka and Dal Makhani were outstanding. Very quick service!', source: 'QR' },
      { customerId: customers[1].id, rating: 'FOUR', comment: 'Great ambience on the rooftop patio. Garlic naan was super crisp.', source: 'POS' },
      { customerId: customers[2].id, rating: 'FIVE', comment: 'Best Butter Chicken in South Mumbai! Loved the hospitality.', source: 'QR' },
      { customerId: customers[3].id, rating: 'FOUR', comment: 'Quick takeaway packaging and piping hot food.', source: 'MANUAL' },
    ]) {
      await post(`/outlets/${flagshipOutlet.id}/feedback`, fb);
    }
  }

  console.log(`-> CRM (${customers.length} customers, ${coupons.length} coupons). Seeding POS/Online orders...`);
  // 10. POS Orders, Online/Delivery Orders, KOTs & Payments (populates Dashboard, POS, KDS, Cashier, Online Orders, Reports!)
  const seedOrdersForOutlet = async (outlet) => {
    let existingOrders = asList((await get(`/outlets/${outlet.id}/orders?limit=30`)).data);
    const hasCompleted = existingOrders.filter((o) => o.status === 'COMPLETED').length >= 3;
    const hasOnline = existingOrders.some((o) => o.orderType === 'DELIVERY' || o.aggregatorPlatform);
    if (hasCompleted && hasOnline || menuItems.length < 4) return existingOrders;

    const outletTables = asList((await get(`/outlets/${outlet.id}/tables`)).data);
    const findItem = (keyword, fallbackIdx) => menuItems.find((i) => i.name.includes(keyword)) || menuItems[fallbackIdx % menuItems.length];

    const createOrderFlow = async (label, payload, lines, payMethod, completeOrder = false, acceptOnline = false) => {
      console.log(`   -> Creating order: ${label} (${outlet.outletCode})...`);
      const o = await post(`/outlets/${outlet.id}/orders`, payload);
      if (!o.ok) {
        console.warn(`WARN Order create [${outlet.outletCode} ${label}]: ${o.status} ${o.raw?.message}`);
        return null;
      }
      const oid = o.data.id;
      for (const [item, qty] of lines) {
        const itRes = await post(`/orders/${oid}/items`, { menuItemId: item.id, quantity: qty });
        if (!itRes.ok) console.warn(`WARN Add item [${label}]: ${itRes.status} ${itRes.raw?.message}`);
      }
      if (acceptOnline) {
        const accRes = await patch(`/online-orders/${oid}/accept`, { prepMinutes: 20 });
        if (!accRes.ok) console.warn(`WARN Accept online [${label}]: ${accRes.status} ${accRes.raw?.message}`);
      }
      const kotRes = await post(`/orders/${oid}/kot`, {});
      const kotId = kotRes.data?.id || kotRes.data?.kots?.[0]?.id;
      if (kotId) {
        await patch(`/kots/${kotId}/prepare`, {});
        if (completeOrder) {
          await patch(`/kots/${kotId}/ready`, {});
          await patch(`/outlets/${outlet.id}/orders/${oid}/serve`, {});
        }
      } else if (!kotRes.ok) {
        console.warn(`WARN KOT [${label}]: ${kotRes.status} ${kotRes.raw?.message}`);
      }

      if (payMethod) {
        const refreshed = await get(`/orders/${oid}`);
        const due = refreshed.data?.balanceDue || refreshed.data?.totalAmount || '500.00';
        if (Number(due) > 0) {
          const payRes = await post(`/orders/${oid}/payments`, {
            paymentMethod: payMethod,
            amount: String(due),
            notes: `Demo ${payMethod} settlement`,
          });
          if (!payRes.ok) console.warn(`WARN Pay [${label}]: ${payRes.status} ${payRes.raw?.message}`);
        }
      }
      if (completeOrder) {
        const compRes = await patch(`/outlets/${outlet.id}/orders/${oid}/complete`, {});
        if (!compRes.ok) console.warn(`WARN Complete [${label}]: ${compRes.status} ${compRes.raw?.message}`);
      }
      return oid;
    };

    const pickFreeTable = (idx) => outletTables.filter((t) => t.status === 'AVAILABLE')[idx]?.id || outletTables[idx % Math.max(1, outletTables.length)]?.id;

    // 1-3. Completed & Paid Dine-In & Takeaway orders
    await createOrderFlow('Dine-In UPI Completed',
      { orderType: 'DINE_IN', tableId: pickFreeTable(0), customerId: customers[0]?.id, guestName: 'Aarav Sharma', guestCount: 2 },
      [[findItem('Paneer Tikka', 0), 2], [findItem('Dal Makhani', 2), 1]],
      'UPI',
      true,
    );
    await createOrderFlow('Dine-In Card Completed',
      { orderType: 'DINE_IN', tableId: pickFreeTable(1), customerId: customers[4]?.id, guestName: 'Kabir Malhotra', guestCount: 4 },
      [[findItem('Chicken Tandoori', 1), 1], [findItem('Butter Chicken', 2), 2]],
      'CARD',
      true,
    );
    await createOrderFlow('Takeaway Cash Completed',
      { orderType: 'TAKEAWAY', customerId: customers[1]?.id, guestName: 'Priya Patel' },
      [[findItem('Biryani', 4), 2], [findItem('Cold Coffee', 5), 2]],
      'CASH',
      true,
    );
    // 4. Paid & Completed Swiggy Online Order
    await createOrderFlow('Swiggy Online Completed',
      {
        orderType: 'DELIVERY',
        aggregatorPlatform: 'SWIGGY',
        aggregatorOrderId: `SWG-${outlet.outletCode}-${Date.now().toString().slice(-4)}`,
        deliveryFee: '45.00',
        deliveryAddress: { line1: '402 Sea Breeze Apts, Marine Drive', city: 'Mumbai', pincode: '400020' },
        customerId: customers[2]?.id,
        guestName: 'Rohan Verma',
        guestPhone: '+919820077889',
      },
      [[findItem('Paneer Tikka Masala', 1), 1], [findItem('Gulab Jamun', 4), 2]],
      'UPI',
      true,
      true,
    );
    // 5. Active / Live Zomato Online Order (PREPARING)
    await createOrderFlow('Zomato Online Live',
      {
        orderType: 'DELIVERY',
        aggregatorPlatform: 'ZOMATO',
        aggregatorOrderId: `ZOM-${outlet.outletCode}-${Date.now().toString().slice(-4)}`,
        deliveryFee: '40.00',
        deliveryAddress: { line1: '18 Pali Hill Road, Bandra West', city: 'Mumbai', pincode: '400050' },
        customerId: customers[3]?.id,
        guestName: 'Sneha Nair',
        guestPhone: '+919820033445',
      },
      [[findItem('Butter Chicken', 2), 1], [findItem('Corn', 0), 1]],
      null,
      false,
      true,
    );
    // 6. Active Unpaid Dine-In Order (PREPARING in KDS + Occupied Table + Cashier Pending Bills)
    await createOrderFlow('Dine-In Live Unpaid',
      { orderType: 'DINE_IN', tableId: pickFreeTable(2), customerId: customers[5]?.id, guestName: 'Meera Iyer', guestCount: 3 },
      [[findItem('Hara Bhara', 0), 1], [findItem('Masala Chai', 5), 3]],
      null,
      false,
    );

    existingOrders = asList((await get(`/outlets/${outlet.id}/orders?limit=30`)).data);
    return existingOrders;
  };

  const flagshipOrders = await seedOrdersForOutlet(flagshipOutlet);
  const expressOrders = await seedOrdersForOutlet(expressOutlet);
  const bkcOrders = await seedOrdersForOutlet(bkcOutlet);

  console.log('-> Orders done. Seeding devices, integrations & notifications...');
  // 11. Settings & Devices + Integrations
  let devices = asList((await get(`/outlets/${flagshipOutlet.id}/devices`)).data);
  for (const dev of [
    { deviceType: 'POS_TERMINAL', deviceName: 'Main Billing Counter POS', deviceCode: 'POS-TERM-01', ipAddress: '192.168.1.50' },
    { deviceType: 'KDS', deviceName: 'Hot Kitchen KDS Screen', deviceCode: 'KDS-MAIN-01', ipAddress: '192.168.1.55' },
    { deviceType: 'PRINTER', deviceName: 'KOT Thermal Printer 80mm', deviceCode: 'PRN-KITCHEN-01', ipAddress: '192.168.1.100', printerType: 'THERMAL_NETWORK', printerWidth: 80 },
    { deviceType: 'CASH_DRAWER', deviceName: 'Counter 1 Cash Drawer', deviceCode: 'DRAWER-01', ipAddress: '192.168.1.51' },
  ]) {
    await ensureItem(devices, (x) => x.deviceCode === dev.deviceCode, () => post(`/outlets/${flagshipOutlet.id}/devices`, dev), `Device ${dev.deviceCode}`);
  }
  devices = asList((await get(`/outlets/${flagshipOutlet.id}/devices`)).data);

  let integrations = asList((await get(`/businesses/${primaryBiz.id}/integrations`)).data);
  for (const conn of [
    { outletId: flagshipOutlet.id, connectorType: 'AGGREGATOR', platform: 'SWIGGY', status: 'ACTIVE', config: { restaurantId: 'SWG-MUM-1042', autoAccept: true } },
    { outletId: flagshipOutlet.id, connectorType: 'PAYMENT_GATEWAY', platform: 'RAZORPAY', status: 'ACTIVE', config: { merchantId: 'RZP-SPICE01', mode: 'LIVE' } },
  ]) {
    await ensureItem(integrations, (x) => x.platform === conn.platform, () => post(`/businesses/${primaryBiz.id}/integrations`, conn), `Integration ${conn.platform}`);
  }
  integrations = asList((await get(`/businesses/${primaryBiz.id}/integrations`)).data);

  // 12. Notifications
  let notifications = asList((await get('/notifications?limit=20')).data);
  if (notifications.length < 3) {
    for (const n of [
      { type: 'SHIFT_REMINDER', title: 'Dinner Rush Specials Ready', body: 'Winter Tandoor Festival dishes are live on POS and Swiggy/Zomato.' },
      { type: 'INVENTORY_ALERT', title: 'Scheduled Stock Audit Tonight', body: 'Please verify Amul Butter and Cooking Cream closing stock after day-end.' },
      { type: 'SYSTEM_UPDATE', title: 'Multi-Outlet Sync Active', body: 'Spice Garden Flagship and Express sales are synced in Rollup analytics.' },
    ]) {
      await post(`/outlets/${flagshipOutlet.id}/notifications/broadcast`, n);
    }
    notifications = asList((await get('/notifications?limit=20')).data);
  }

  console.log('\n=== SEED SUMMARY ===');
  console.log(JSON.stringify({
    api: API,
    subscriptionPlans: plans.length,
    businesses: businesses.length,
    totalOutletsSeeded: allSeedOutlets.length,
    menuCategories: categories.length,
    menuItems: menuItems.length,
    modifierGroups: modGroups.length,
    combos: combos.length,
    users: users.length,
    roles: roles.length,
    staffProfiles: staffList.length,
    ingredients: ingredients.length,
    suppliers: suppliers.length,
    purchaseOrders: purchaseOrders.length,
    customers: customers.length,
    coupons: coupons.length,
    loyaltyTiers: tiers.length,
    flagshipOrders: flagshipOrders.length,
    expressOrders: expressOrders.length,
    bkcOrders: bkcOrders.length,
    devices: devices.length,
    integrations: integrations.length,
    notifications: notifications.length,
  }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
