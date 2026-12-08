<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\HeldSaleController;
use App\Http\Controllers\PosController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

// ---------- Login ----------
Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'create'])->name('login');
    Route::post('/login', [AuthController::class, 'store'])->middleware('throttle:6,1');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'destroy'])->name('logout');

    // My account (change password) — everyone
    Route::get('/account', [AccountController::class, 'edit'])->name('account');
    Route::put('/account/password', [AccountController::class, 'updatePassword'])->name('account.password');

    // ---------- Everyone: owner, manager, staff ----------
    Route::get('/', [PosController::class, 'index'])->name('pos');
    Route::post('/sales', [SaleController::class, 'store'])->name('sales.store');
    Route::get('/sales', [SaleController::class, 'index'])->name('sales.index');
    Route::get('/sales/{sale}', [SaleController::class, 'show'])->name('sales.show');

    // Hold / resume a sale
    Route::post('/held-sales', [HeldSaleController::class, 'store'])->name('held.store');
    Route::delete('/held-sales/{heldSale}', [HeldSaleController::class, 'destroy'])->name('held.destroy');

    // Customer display (second window facing the customer)
    Route::get('/display', fn () => \Inertia\Inertia::render('Pos/Display'))->name('display');

    // ---------- Owner + manager ----------
    Route::middleware('role:owner,manager')->group(function () {
        Route::get('/products', [ProductController::class, 'index'])->name('products.index');
        Route::post('/products', [ProductController::class, 'store'])->name('products.store');
        Route::get('/products/export', [ProductController::class, 'export'])->name('products.export');
        Route::post('/products/bulk', [ProductController::class, 'bulk'])->name('products.bulk');
        Route::put('/products/{product}', [ProductController::class, 'update'])->name('products.update');
        Route::delete('/products/{product}', [ProductController::class, 'destroy'])->name('products.destroy');

        Route::get('/reports', [ReportController::class, 'index'])->name('reports.index');
        Route::get('/reports/export', [ReportController::class, 'export'])->name('reports.export');
    });

    // ---------- Owner only ----------
    Route::middleware('role:owner')->group(function () {
        Route::get('/users', [UserController::class, 'index'])->name('users.index');
        Route::post('/users', [UserController::class, 'store'])->name('users.store');
        Route::put('/users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::delete('/users/{user}', [UserController::class, 'destroy'])->name('users.destroy');

        Route::get('/settings', [SettingController::class, 'edit'])->name('settings.edit');
        // POST (not PUT) because the form can upload an image.
        Route::post('/settings', [SettingController::class, 'update'])->name('settings.update');
    });
});
