<?php

namespace App\Enums;

enum AccessDecision: string
{
    case Granted = 'GRANTED';
    case Denied = 'DENIED';
}
