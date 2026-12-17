<?php

namespace App\Services;

class PdfReportService
{
    public function textReport(string $title, array $header, array $rows): string
    {
        $lines = [$title, '', implode(' | ', $header)];
        foreach ($rows as $row) {
            $row = array_map(fn ($v) => is_scalar($v) ? (string) $v : '', $row);
            $lines[] = implode(' | ', array_map(fn ($v) => $this->ascii($v), $row));
        }

        return $this->build($lines);
    }

    private function ascii(string $text): string
    {
        $clean = preg_replace('/[^\x20-\x7E]/', '?', $text) ?? '';

        return strlen($clean) > 110 ? substr($clean, 0, 110) : $clean;
    }

    private function build(array $lines): string
    {
        $content = "BT /F1 10 Tf 40 800 Td 14 TL\n";
        foreach ($lines as $line) {
            $content .= '('.str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $line).") Tj T*\n";
        }
        $content .= "ET\n";
        $compressed = gzcompress($content);

        $objects = [];
        $objects[] = "<< /Type /Catalog /Pages 2 0 R >>";
        $objects[] = "<< /Type /Pages /Kids [3 0 R] /Count 1 >>";
        $objects[] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>";
        $objects[] = '<< /Filter /FlateDecode /Length '.strlen($compressed).' >>'."\nstream\n".$compressed."\nendstream";
        $objects[] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

        $pdf = "%PDF-1.4\n";
        $offsets = [];
        foreach ($objects as $i => $object) {
            $offsets[] = strlen($pdf);
            $pdf .= ($i + 1)." 0 obj\n".$object."\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= "xref\n0 6\n0000000000 65535 f \n";
        foreach ($offsets as $offset) {
            $pdf .= sprintf("%010d 00000 n \n", $offset);
        }
        $pdf .= "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";

        return $pdf;
    }
}
