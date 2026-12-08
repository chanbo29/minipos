<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

class UserSeeder extends Seeder
{
    /**
     * Demo accounts. Log in as "owner" and change the passwords!
     */
    public function run(): void
    {
        $accounts = [
            ['name' => 'Chheng', 'username' => 'owner', 'role' => User::OWNER],
            ['name' => 'Demo Manager', 'username' => 'manager', 'role' => User::MANAGER],
            ['name' => 'Demo Staff', 'username' => 'staff', 'role' => User::STAFF],
        ];

        foreach ($accounts as $account) {
            User::updateOrCreate(
                ['username' => $account['username']],
                [...$account, 'password' => 'password', 'is_active' => true],
            );
        }
    }
}
