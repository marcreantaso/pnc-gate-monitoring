<?php

namespace App\Services;

use App\Enums\UserStatus;
use App\Models\Presence;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class StudentCsvService
{
    public const HEADER = ['student_number', 'full_name', 'email', 'program', 'department', 'year', 'section', 'status'];

    public const MAX_ROWS = 1000;

    public function templatePath(): string
    {
        return database_path('templates/students-import.csv');
    }

    public function students()
    {
        return User::query()->whereNull('role')->orderBy('display_id')->get();
    }

    public function import(UploadedFile $file): array
    {
        $report = ['imported' => [], 'errors' => []];
        $handle = fopen($file->getRealPath(), 'r');
        if ($handle === false) {
            $report['errors'][] = ['row' => 1, 'message' => 'Could not read uploaded file.'];

            return $report;
        }

        $header = fgetcsv($handle);
        $header = $header ? array_map(fn ($h) => trim(ltrim((string) $h, "\xEF\xBB\xBF")), $header) : [];
        if ($header !== self::HEADER) {
            fclose($handle);
            $report['errors'][] = ['row' => 1, 'message' => 'Header must be exactly: '.implode(',', self::HEADER)];

            return $report;
        }

        $seen = [];
        $rowNumber = 1;
        while (($row = fgetcsv($handle)) !== false) {
            $rowNumber++;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            if (count($report['imported']) + count($report['errors']) >= self::MAX_ROWS) {
                $report['errors'][] = ['row' => $rowNumber, 'message' => 'Import limit of '.self::MAX_ROWS.' rows exceeded.'];
                break;
            }
            $data = array_combine(self::HEADER, array_pad(array_map(fn ($v) => trim((string) $v), $row), count(self::HEADER), ''));
            $error = $this->validateRow($data, $seen);
            if ($error !== null) {
                $report['errors'][] = ['row' => $rowNumber, 'message' => $error];
                continue;
            }
            $seen[$data['student_number']] = true;
            try {
                $user = User::create([
                    'display_id' => $data['student_number'],
                    'full_name' => $data['full_name'],
                    'email' => $data['email'],
                    'password' => Hash::make(Str::random(24)),
                    'role' => null,
                    'department' => $data['department'] !== '' ? $data['department'] : 'Student',
                    'program' => $data['program'] !== '' ? $data['program'] : null,
                    'year_level' => $data['year'] !== '' ? $data['year'] : null,
                    'section' => $data['section'] !== '' ? $data['section'] : null,
                    'status' => $data['status'] !== '' ? $data['status'] : UserStatus::Active->value,
                ]);
                Presence::create(['user_id' => $user->id, 'is_inside' => false]);
                $report['imported'][] = $data['student_number'];
            } catch (QueryException) {
                $report['errors'][] = ['row' => $rowNumber, 'message' => 'Database rejected this row (duplicate student_number or email).'];
            }
        }
        fclose($handle);

        return $report;
    }

    private function validateRow(array $data, array $seen): ?string
    {
        if ($data['student_number'] === '') {
            return 'student_number is required.';
        }
        if (strlen($data['student_number']) > 32) {
            return 'student_number exceeds 32 characters.';
        }
        if (isset($seen[$data['student_number']]) || User::where('display_id', $data['student_number'])->exists()) {
            return 'student_number already exists.';
        }
        if ($data['full_name'] === '') {
            return 'full_name is required.';
        }
        if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return 'email is invalid.';
        }
        if (User::where('email', $data['email'])->exists()) {
            return 'email already exists.';
        }
        if (strlen($data['program']) > 80 || strlen($data['department']) > 80 || strlen($data['year']) > 20 || strlen($data['section']) > 32) {
            return 'program/department/year/section exceeds maximum length.';
        }
        if ($data['status'] !== '' && !in_array($data['status'], [UserStatus::Active->value, UserStatus::Suspended->value], true)) {
            return 'status must be active or suspended.';
        }

        return null;
    }
}
