PnCGA gate alert

Type: {{ $alert->type }}
Severity: {{ $alert->severity }}
Message: {{ $alert->message }}
Gate: {{ $alert->gate?->name ?? 'n/a' }}
Time: {{ $alert->created_at?->toDateTimeString() }}
