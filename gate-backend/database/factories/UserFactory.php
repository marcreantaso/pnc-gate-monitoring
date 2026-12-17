<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;

/**
 * Test/demo factory only — never used by production seeders.
 *
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected $model = User::class;

    public function definition(): array
    {
        return [
            'display_id' => 'DEMO-'.$this->faker->unique()->numerify('####'),
            'full_name' => $this->faker->name(),
            'email' => $this->faker->unique()->safeEmail(),
            'password' => Hash::make('password'),
            'role' => null,
            'department' => 'Demo Program',
            'program' => 'Demo Program',
            'year_level' => '1',
            'section' => 'Demo',
            'status' => 'active',
        ];
    }

    public function admin(): static
    {
        return $this->state(fn () => [
            'display_id' => 'DEMO-ADMIN-'.$this->faker->unique()->numerify('###'),
            'role' => \App\Enums\UserRole::Admin,
        ]);
    }
}
