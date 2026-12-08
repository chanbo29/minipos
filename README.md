# MiniPOS — Point of Sale System

A mini-mart point of sale system built with:

- **Backend:** Laravel 12 (PHP)
- **Frontend:** React 19 with Inertia.js (Laravel + React in one project)
- **Database:** SQLite3 (`database/database.sqlite`)

## Login accounts (demo)

| Role | Username | Password | Can use |
|---|---|---|---|
| **Owner** (admin) | `owner` | `password` | Everything + **Users** + **Settings** |
| **Manager** | `manager` | `password` | New sale, Products, Sales history, Reports |
| **Staff** | `staff` | `password` | New sale, Sales history |

Change these passwords after the first login (click your name at the top right → **Change password**).
The owner creates more Manager and Staff accounts on the **Users** page.

## Features

| Page | Who | What it does |
|---|---|---|
| **Log in** (`/login`) | everyone | Username + password. Disabled accounts cannot log in. 6 wrong tries per minute max. |
| **New sale** (`/`) | all roles | Product grid with category filter, live search and barcode scanning (scan or type the barcode, press Enter). Cart with quantity buttons, discount (quick 0/5/10% buttons **or type any discount as % or $**), VAT, total in USD and riel. Payment by Cash **in USD or Khmer riel** (change shown in both currencies), **KHQR (shows your QR image; “Show to customer” makes it full screen)** or Card. Saves the sale with the logged-in cashier, reduces stock and shows a 58 mm receipt you can print. |
| **Products** (`/products`) | owner, manager | Add, edit, delete and search products with a **buy price and a sell price** (profit per item and margin shown as you type). **Upload a photo for each product** (shown on the New sale screen). Optional **expiry date**: products expiring within 7 days get a badge and expired ones cannot be sold. **Create a new category right in the product form** (“+ New category…”). Products that already have sales are hidden instead of deleted. |
| **Sales history** (`/sales`) | all roles | All sales with live invoice search and date filter. Click a sale to view and reprint its receipt. |
| **Reports** (`/reports`) | owner, manager | Pick **Today / Last 7 days / This month / Custom range**, then **Download Excel** (the sheets and columns chosen in Settings) or **Download PDF**. Shows revenue, **profit and margin**, orders, items sold, average order, 7-day revenue chart, top products (with profit), payment methods, low stock and an **Expired / expiring in 7 days** list. |
| **Hold & resume** (New sale) | all roles | **Hold** puts the current cart aside with an optional note; **Held sales** lists them to **Resume** or delete. |
| **Customer display** (`/display`) | all roles | Click **Customer display** on New sale and drag the window to a screen facing the customer. It shows items and the total live, your KHQR when paying by KHQR, and “Thank you” with the change. Open it in the same browser as the New sale screen. |
| **Users** (`/users`) | owner | Create, edit, disable or delete Manager and Staff accounts, reset their passwords. |
| **Settings** (`/settings`) | owner | VAT rate, exchange rate, receipt (shop name, address, phone, bottom message, show riel total) with a live receipt preview, and **upload / change / remove the KHQR image**. Two **Excel export** sections: **Products** (which columns the Products Excel has) and **Reports** (which sheets — Summary, Revenue by day, Top products, All sales — and which columns of the All sales sheet, including total in riel and profit per sale). The PDF report is not affected. |
| **My account** (`/account`) | all roles | Change your own password. |

Totals are always recalculated on the server (in cents), so the frontend can't change prices.

## Requirements

- PHP 8.2 or newer with the `pdo_sqlite`, `sqlite3`, `mbstring`, `openssl` and `fileinfo` extensions enabled (in `php.ini`)
- Composer
- Node.js 20 or newer + npm

## Setup (first time)

Open a terminal in this folder (`C:\final_project_laravel`) and run:

```bash
composer setup
```

This installs the PHP and JavaScript packages, creates `.env`, generates the app key, creates `database/database.sqlite`, creates the tables, adds the demo accounts and sample products, and builds the React frontend.

### Updating an existing install

After copying a new version, run:

```bash
npm install
php artisan migrate
```

This adds any new columns (product photo, typed discount, cash in riel, buy price) and keeps your data.
Products that existed before the buy price was added show **Not set**: open each one and type its buy price.

### Already installed before the login update?

The database tables changed (users now have username/role, new settings table). Rebuild the database once:

```bash
php artisan migrate:fresh --seed
```

(This deletes old test sales and products and adds the demo data again.)

## Run

```bash
composer run dev
```

Then open **http://localhost:8000** and log in.

`composer run dev` starts the PHP server on port 8000 and Vite (hot reload for React).
`composer serve` starts only the PHP server (uses the already-built frontend in `public/build`).

> Both use PHP's built-in server (`php -S 127.0.0.1:8000 -t public server.php`).
> On some Windows PHP installs `php artisan serve` fails with *"Failed to listen on 127.0.0.1:8000 (reason: ?)"*.
> To make `php artisan serve` work too, open your `php.ini` (run `php --ini` to find it) and change
> `variables_order = "GPCS"` to `variables_order = "EGPCS"`.

## Settings

Most settings are changed by the owner on the **Settings** page and saved in the database.
The values in `.env` are only the starting values:

```env
POS_SHOP_NAME="MiniPOS Mart"
POS_SHOP_ADDRESS="Phnom Penh, Cambodia"
POS_SHOP_PHONE="066 901 490"
POS_TAX_RATE=10
POS_KHR_RATE=4100
```

The KHQR image is saved in `public/uploads/` and product photos in `public/uploads/products/`.

## Put it on a VPS

See **[DEPLOY.md](DEPLOY.md)**. In short: `push-to-github.bat` on your PC, then `bash deploy.sh` on the server (aaPanel steps included).

## Reset the database

```bash
php artisan migrate:fresh --seed
```

## Run the tests

```bash
php artisan test
```

## Printing receipts

The receipt is sized for a **58 mm thermal printer**. Click **Print receipt**, choose your receipt printer, set paper size to 58 mm and margins to *None*.

## Project structure

```
app/Http/Controllers/
    AuthController.php       Log in / log out
    AccountController.php    Change own password
    PosController.php        New sale screen
    SaleController.php       Checkout, sales history, receipt
    ProductController.php    Product CRUD + new category
    ReportController.php     Reports
    UserController.php       Owner: manage accounts
    SettingController.php    Owner: tax, receipt, KHQR image
app/Http/Middleware/
    HandleInertiaRequests.php   Shared props (logged-in user, settings, flash)
    EnsureRole.php              role:owner,manager route protection
app/Models/                  User, Category, Product, Sale, SaleItem, Setting
config/pos.php               Starting values for settings (from .env)
database/migrations/         users, categories, products, sales, sale_items, settings
database/seeders/            UserSeeder (demo accounts), ProductSeeder (sample products)
resources/js/
    app.jsx                  Inertia + React entry
    Layouts/AppLayout.jsx    Top bar, menu by role, user menu
    Pages/Auth/Login.jsx
    Pages/Pos/Index.jsx      New sale screen (incl. KHQR, hold/resume, barcode scanning)
    Pages/Pos/Display.jsx    Customer display (second screen)
    Pages/Products/Index.jsx
    Pages/Sales/Index.jsx, Show.jsx
    Pages/Reports/Index.jsx
    Pages/Users/Index.jsx
    Pages/Settings/Edit.jsx
    Pages/Account/Edit.jsx
    Components/Receipt.jsx   58 mm receipt
    lib/exportReport.js      Excel (xlsx) and PDF (jsPDF) report downloads
resources/css/app.css        All styles (clean white theme)
routes/web.php               Routes and who can open them
server.php                   Router for PHP's built-in server
tests/Feature/               PosTest, AuthAndSettingsTest, DiscountAndImageTest, CashCurrencyTest, ProfitTest, BarcodeSearchTest, NewFeaturesTest
```

## Database tables

- **users** — id, name, username, email, role (owner / manager / staff), is_active, password
- **categories** — id, name
- **products** — id, category_id, name, barcode, cost_price (buy price), price (sell price), stock, expiry_date, image, is_active
- **sales** — id, invoice_no, user_id, cashier, subtotal, discount_type (percent / amount), discount_percent, discount, tax_rate, tax, total, total_khr, payment_method, cash_currency (USD / KHR), cash_received, cash_received_khr, change, change_khr
- **sale_items** — id, sale_id, product_id, product_name, unit_price, unit_cost (buy price at the time of sale), quantity, line_total
- **held_sales** — id, user_id, note, items (JSON), discount_type, discount_value
- **settings** — key, value (shop name, address, phone, receipt footer, tax rate, exchange rate, KHQR image, Excel export choices for Products and Reports)
