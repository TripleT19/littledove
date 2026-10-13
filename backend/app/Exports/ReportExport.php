<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\WithMultipleSheets;

class ReportExport implements WithMultipleSheets
{
    public function __construct(private array $sheets) {}

    public function sheets(): array
    {
        return array_map(
            fn ($data) => new ReportSheet(
                $data['title'],
                $data['headers'],
                $data['rows'],
            ),
            $this->sheets
        );
    }
}