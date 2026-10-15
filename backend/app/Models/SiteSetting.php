<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class SiteSetting extends Model
{
    protected $fillable = ['key', 'value', 'type'];

    /* ══════════════════════════════════════════════════════════════
       BASIC HELPERS
       ══════════════════════════════════════════════════════════════ */

    /**
     * Read a setting value by key.
     */
    public static function get(string $key, mixed $default = null): mixed
    {
        $row = static::query()->where('key', $key)->first();
        return $row?->value ?? $default;
    }

    /**
     * Write (or overwrite) a setting.
     */
    public static function put(string $key, mixed $value, string $type = 'text'): void
    {
        static::updateOrCreate(
            ['key' => $key],
            ['value' => $value, 'type' => $type],
        );

        Cache::forget('site_settings:all');
        Cache::forget('site_settings:semester');
    }

    /**
     * All settings as a key => value array (cached 5 min).
     */
    public static function all_cached(): array
    {
        return Cache::remember('site_settings:all', 300, function () {
            return static::query()->pluck('value', 'key')->all();
        });
    }

    /* ══════════════════════════════════════════════════════════════
       SEMESTER — used by the public booking flow
       ══════════════════════════════════════════════════════════════ */

    /**
     * Return the current semester window.
     *
     * Priority:
     *   1. Explicit semester_* settings from the admin panel
     *   2. Auto-computed default (current month → +4 months)
     *
     * The result is always:
     *   [
     *     'name'  => 'Semester 1 · 2025/26',
     *     'start' => '2026-01-01',
     *     'end'   => '2026-05-01',
     *   ]
     */
    public static function currentSemester(): array
    {
        return Cache::remember('site_settings:semester', 300, function () {
            $name  = static::get('semester_name');
            $start = static::get('semester_start');
            $end   = static::get('semester_end');

            $startDate = $start
                ? \Carbon\Carbon::parse($start)->startOfDay()
                : now()->startOfMonth();

            $endDate = $end
                ? \Carbon\Carbon::parse($end)->startOfDay()
                : $startDate->copy()->addMonths(4);

            return [
                'name'  => $name ?: static::defaultSemesterName($startDate),
                'start' => $startDate->toDateString(),
                'end'   => $endDate->toDateString(),
            ];
        });
    }

    /**
     * Build a nice default name like "Semester 2 · 2025/26".
     */
    private static function defaultSemesterName(\Carbon\Carbon $start): string
    {
        $month  = (int) $start->format('n');
        $year   = (int) $start->format('Y');

        // Malawi academic calendar (approximate):
        //   Semester 1 ≈ Jan–May
        //   Semester 2 ≈ Aug–Dec
        // Academic year spans the calendar year — e.g. "2025/26" starting Aug 2025.
        if ($month >= 8) {
            $academicStart = $year;
            $academicEnd   = $year + 1;
            $semesterNo    = 1;
        } else {
            $academicStart = $year - 1;
            $academicEnd   = $year;
            $semesterNo    = 2;
        }

        return sprintf(
            'Semester %d · %d/%02d',
            $semesterNo,
            $academicStart,
            $academicEnd % 100,
        );
    }

    /* ══════════════════════════════════════════════════════════════
       DEFAULT SEEDER
       ══════════════════════════════════════════════════════════════ */

    /**
     * Ensure the semester_* keys exist. Safe to call any time.
     * Call this from a seeder or a one-off tinker command.
     */
    public static function ensureSemesterDefaults(): void
    {
        static::firstOrCreate(
            ['key' => 'semester_name'],
            ['value' => null, 'type' => 'text'],
        );
        static::firstOrCreate(
            ['key' => 'semester_start'],
            ['value' => now()->startOfMonth()->toDateString(), 'type' => 'text'],
        );
        static::firstOrCreate(
            ['key' => 'semester_end'],
            ['value' => now()->startOfMonth()->addMonths(4)->toDateString(), 'type' => 'text'],
        );
    }
}