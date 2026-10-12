export const DEMO_DATA = {
  outlets: [
    { id: 1, name: "Cafe — Kanging'ina Campus", type: 'cafe',       campus: "UNILIA Kanging'ina" },
    { id: 2, name: "Cafe — Laws Campus",        type: 'cafe',       campus: "UNILIA Laws" },
    { id: 3, name: "Restaurant — Laws Campus",  type: 'restaurant', campus: "UNILIA Laws" },
    { id: 4, name: "Bakery — Laws Campus",      type: 'bakery',     campus: "UNILIA Laws" },
    { id: 5, name: "Hostels — Laws Campus",     type: 'hostel',     campus: "UNILIA Laws" },
    { id: 6, name: "Car Hire",                  type: 'car_hire' },
  ],
  menu_items: [
    { id: 1, outlet_id: 1, name: 'Tea & Chapati',   category: 'breakfast', price: 60,  cost_price: 25 },
    { id: 2, outlet_id: 1, name: 'Rice & Beans',    category: 'main',      price: 150, cost_price: 70 },
    { id: 3, outlet_id: 2, name: 'Ugali & Sukuma',  category: 'main',      price: 130, cost_price: 55 },
    { id: 4, outlet_id: 2, name: 'Chapati Beef',    category: 'main',      price: 180, cost_price: 90 },
    { id: 5, outlet_id: 3, name: 'Grilled Chicken', category: 'main',      price: 550, cost_price: 300 },
    { id: 6, outlet_id: 3, name: 'Fish & Chips',    category: 'main',      price: 480, cost_price: 250 },
    { id: 7, outlet_id: 4, name: 'White Bread',     category: 'bakery',    price: 70,  cost_price: 35 },
    { id: 8, outlet_id: 4, name: 'Chocolate Cake',  category: 'bakery',    price: 150, cost_price: 65 },
    { id: 9, outlet_id: 4, name: 'Mandazi (4pc)',   category: 'bakery',    price: 40,  cost_price: 15 },
  ],
  vehicles: [
    { id: 1, plate_no: 'KDA 123X', make: 'Toyota', model: 'Prado',    year: 2019, seats: 7,  daily_rate: 12000, status: 'available' },
    { id: 2, plate_no: 'KDB 456Y', make: 'Nissan', model: 'Note',     year: 2020, seats: 5,  daily_rate: 5500,  status: 'available' },
    { id: 3, plate_no: 'KDC 789Z', make: 'Toyota', model: 'Hiace',    year: 2018, seats: 14, daily_rate: 15000, status: 'available' },
    { id: 4, plate_no: 'KDD 012W', make: 'Subaru', model: 'Forester', year: 2021, seats: 5,  daily_rate: 9000,  status: 'maintenance' },
  ],
  rooms: [
    { id: 1, hostel_id: 1, room_number: 'A101', room_type: 'single', capacity: 1, occupied: 0, price_per_semester: 18000, status: 'available' },
    { id: 2, hostel_id: 1, room_number: 'A102', room_type: 'double', capacity: 2, occupied: 1, price_per_semester: 12000, status: 'available' },
    { id: 3, hostel_id: 1, room_number: 'A103', room_type: 'quad',   capacity: 4, occupied: 0, price_per_semester: 8000,  status: 'available' },
    { id: 4, hostel_id: 2, room_number: 'B201', room_type: 'double', capacity: 2, occupied: 0, price_per_semester: 12000, status: 'available' },
  ],
  hostels: [
    { id: 1, outlet_id: 5, name: 'Dove Male Hostel',   gender: 'male' },
    { id: 2, outlet_id: 5, name: 'Dove Female Hostel', gender: 'female' },
  ],
  users: [
    { id: 1, full_name: 'System Admin',  email: 'admin@littledove.com',   role: 'admin' },
    { id: 2, full_name: 'Grace Mwangi',  email: 'coo@littledove.com',     role: 'coo' },
    { id: 3, full_name: 'Peter Ochieng', email: 'manager@littledove.com', role: 'manager' },
    { id: 4, full_name: 'Chef Amina',    email: 'chef@littledove.com',    role: 'chef' },
    { id: 5, full_name: 'Baker John',    email: 'baker@littledove.com',   role: 'baker' },
    { id: 6, full_name: 'Driver David',  email: 'driver@littledove.com',  role: 'driver' },
  ],
  orders: [
    { id: 1, order_no: 'ORD-0001', outlet_id: 1, order_type: 'takeaway', total: 450,  payment_status: 'paid',   status: 'completed', created_at: new Date().toISOString() },
    { id: 2, order_no: 'ORD-0002', outlet_id: 3, order_type: 'dine_in',  total: 1030, payment_status: 'paid',   status: 'preparing', created_at: new Date().toISOString() },
    { id: 3, order_no: 'ORD-0003', outlet_id: 2, order_type: 'takeaway', total: 310,  payment_status: 'unpaid', status: 'pending',   created_at: new Date().toISOString() },
  ],
  subscriptions: [
    { id: 1, user_name: 'Mary Wanjiku', outlet_id: 1, plan_name: 'Lunch · 30 days',       start_date: '2026-10-01', end_date: '2026-10-31', amount_paid: 5500,  status: 'active' },
    { id: 2, user_name: 'Peter Kip',    outlet_id: 2, plan_name: 'Full Board · 30 days',  start_date: '2026-10-05', end_date: '2026-11-04', amount_paid: 11500, status: 'active' },
  ],
  hostel_bookings: [
    { id: 1, booking_no: 'HB-0001', user_name: 'John Doe',  room_number: 'A102', check_in: '2026-09-01', amount: 12000, status: 'confirmed', payment_status: 'paid' },
  ],
  car_bookings: [
    { id: 1, booking_no: 'CH-0001', user_name: 'Alice Kim', vehicle_plate: 'KDA 123X', pickup_location: 'UNILIA Laws', start_datetime: '2026-10-15', end_datetime: '2026-10-17', total: 24000, status: 'confirmed' },
  ],
  daily_sheets: [
    {
      id: 1,
      sheet_date: new Date().toISOString().slice(0, 10),
      outlet_id: 1,
      prepared_by_name: 'Chef Amina',
      total_revenue: 6900,
      total_cost: 3250,
      total_balance_value: 1500,
      status: 'submitted',
      items: [
        { item_name: 'Tea & Chapati', opening_qty: 20, taken_qty: 30, used_qty: 40, balance_qty: 10, unit_price: 60,  unit_cost: 25 },
        { item_name: 'Rice & Beans',  opening_qty: 15, taken_qty: 25, used_qty: 30, balance_qty: 10, unit_price: 150, unit_cost: 70 },
      ],
    },
  ],
  inventory: [
    { id: 1, outlet_id: 1, name: 'Maize Flour',  unit: 'kg', quantity: 25, reorder_level: 10, unit_cost: 65 },
    { id: 2, outlet_id: 1, name: 'Cooking Oil',  unit: 'L',  quantity: 8,  reorder_level: 10, unit_cost: 220 },
  ],
};

export type DemoData = typeof DEMO_DATA;