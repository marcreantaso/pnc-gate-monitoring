<?php

namespace App\Enums;

enum CredentialType: string
{
    case Barcode = 'BARCODE';
    case Rfid = 'RFID';
    case Qr = 'QR';
}
