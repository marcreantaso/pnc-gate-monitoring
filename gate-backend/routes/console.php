<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('alerts:check-heartbeats')->everyMinute();
