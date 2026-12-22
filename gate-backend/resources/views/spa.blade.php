@php
    $manifestPath = public_path('app/.vite/manifest.json');
    if (!is_file($manifestPath)) {
        $manifestPath = public_path('app/manifest.json');
    }
    $manifest = is_file($manifestPath) ? (json_decode((string) file_get_contents($manifestPath), true) ?: []) : [];
    $entry = $manifest['index.html'] ?? $manifest['src/main.ts'] ?? null;
    $scripts = $entry ? array_filter([$entry['file'] ?? null, ...($entry['imports'] ?? [])]) : [];
    $styles = $entry ? ($entry['css'] ?? []) : [];
@endphp
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/png" href="/app/images/university-crest.png" />
    <title>PnCGA - PnC Gate Access</title>
    @foreach ($styles as $style)
      <link rel="stylesheet" href="/app/{{ $style }}" />
    @endforeach
  </head>
  <body>
    <div id="root"></div>
    @if ($entry)
      @foreach ($scripts as $script)
        <script type="module" src="/app/{{ $script }}"></script>
      @endforeach
    @else
      <p style="font-family: sans-serif; padding: 2rem;">
        Frontend not built. Run <code>npm run build</code> in <code>gate-frontend/</code>.
      </p>
    @endif
  </body>
</html>
