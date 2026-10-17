<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Http\UploadedFile;

class ValidDocument implements ValidationRule
{
    private const MAX_BYTES = 10 * 1024 * 1024;      // 10 MB
    private const EXTENSIONS = ['pdf', 'doc', 'docx'];

    public function __construct(private string $label = 'File') {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (!$value instanceof UploadedFile || !$value->isValid()) {
            $fail("{$this->label} failed to upload. Please try again.");
            return;
        }

        if ($value->getSize() > self::MAX_BYTES) {
            $fail("{$this->label} must be less than 10 MB.");
            return;
        }

        $ext = strtolower($value->getClientOriginalExtension());
        if (!in_array($ext, self::EXTENSIONS, true)) {
            $fail("{$this->label} must be a PDF, DOC, or DOCX file.");
            return;
        }

        /* ── Verify the file's magic bytes match the extension ── */
        $handle = @fopen($value->getRealPath(), 'rb');
        if (!$handle) {
            $fail("{$this->label} could not be read.");
            return;
        }
        $head = fread($handle, 8);
        fclose($handle);

        $ok = match ($ext) {
            'pdf'  => str_starts_with($head, '%PDF-'),
            'doc'  => str_starts_with($head, "\xD0\xCF\x11\xE0"),
            'docx' => str_starts_with($head, "PK\x03\x04"),
            default => false,
        };

        if (!$ok) {
            $fail("{$this->label} does not appear to be a valid {$ext} file.");
        }
    }
}