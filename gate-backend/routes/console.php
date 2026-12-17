<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('alerts:check-heartbeats')->everyMinute();
Schedule::command('presence:snapshot')->hourly()->withoutOverlapping();
Schedule::command('security:prune-retention')->dailyAt('03:30')->withoutOverlapping();
Schedule::command('audit:verify-scheduled')->dailyAt('03:45')->withoutOverlapping();
Schedule::command('backup:database')->dailyAt(sprintf('%02d:00', (int) config('gate.backup.hour')))
    ->timezone((string) config('gate.backup.timezone'))
    ->withoutOverlapping();
