# Phase 0.5 geospatial spot-check sheet

Status: **NOT human verified.** Prepared by Claude on 6 November 2026 for Kyle to check by eye.
Expected codes come from the Phase 0 reference pins (OSM name and Nominatim), not from a person.
To check a row: open the coordinates in OpenStreetMap or Google Maps, see which barangay and city the
spot is in (signs, the official barangay map, local knowledge), then fill `kyle_checked` in sheet.csv
with yes/no and add a note.

| # | Why | Lat, lon | Province | Expected city | Expected barangay | Source A | Source B | V2 lookup | Match | ~m to edge |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Metro Manila | 14.5053, 120.9911 | NCR, Fourth District (Not a Province) | City of Parañaque (1381000000) | Don Galo (1381000002) | OSM object name: Don Galo Barangay Hall | Nominatim: barangay 'Don Galo', city Parañaque | Don Galo (1381000002), City of Parañaque | yes | 205 |
| 2 | Metro Manila | 14.5714, 121.0593 | NCR, Second District (Not a Province) | City of Pasig (1381200000) | Kapitolyo (1381200009) | OSM object name: Kapitolyo Barangay Hall | Nominatim: barangay 'Kapitolyo', city Pasig | Kapitolyo (1381200009), City of Pasig | yes | 382 |
| 3 | Metro Manila, numbered barangay | 14.6452, 120.9728 | NCR, Third District (Not a Province) | City of Caloocan (1380100000) | Barangay 22 (1380100022) | OSM object name: Barangay 22 Barangay Hall | Nominatim: barangay 'Barangay 22', city Caloocan | Barangay 22 (1380100022), City of Caloocan | yes | 84 |
| 4 | Davao | 7.1152, 125.3462 | Davao del Sur | City of Davao (1130700000) | Carmen (1130700029) | OSM object name: Carmen Barangay Hall | Nominatim: barangay 'Carmen', city Davao City | Carmen (1130700029), City of Davao | yes | 422 |
| 5 | Cebu | 10.4412, 123.8209 | Cebu | City of Cebu (0730600000) | Tabunan (0730600079) | OSM object name: Tabunan Barangay Hall | Nominatim: barangay 'Tabunan', city Cebu City | Tabunan (0730600079), City of Cebu | yes | 34 |
| 6 | Cebu (Mandaue) | 10.3395, 123.9225 | Cebu | City of Mandaue (0731300000) | Banilad (0731300003) | OSM object name: Banilad Barangay Hall | Nominatim: barangay 'Banilad', city Mandaue | Banilad (0731300003), City of Mandaue | yes | 260 |
| 7 | Luzon provincial city | 15.1465, 120.5759 | Pampanga | City of Angeles (0330100000) | Pampang (0330100017) | OSM object name: Pampang Barangay Hall | Nominatim: barangay 'Pampang', city Angeles | Pampang (0330100017), City of Angeles | yes | 170 |
| 8 | Luzon provincial city | 15.4925, 120.5953 | Tarlac | City of Tarlac (0306916000) | San Nicolas (0306916069) | OSM object name: San Nicolas Barangay Hall | Nominatim: barangay 'San Nicolas', city Tarlac City | San Nicolas (0306916069), City of Tarlac | yes | 214 |
| 9 | Luzon provincial city | 13.9421, 121.1102 | Batangas | City of Lipa (0401014000) | Bagong Pook (0401014007) | OSM object name: Bagong Pook Barangay Hall | Nominatim: barangay 'Bagong Pook', city Lipa | Bagong Pook (0401014007), City of Lipa | yes | 589 |
| 10 | Visayas (Iloilo) | 10.7272, 122.5481 | Iloilo | City of Iloilo (0631000000) | Dungon A (0631000050) | OSM object name: Dungon A Barangay Hall | Nominatim: barangay 'Dungon A', city Iloilo City | Dungon A (0631000050), City of Iloilo | yes | 98 |
| 11 | Mindanao | 8.4894, 124.7376 | Misamis Oriental | City of Cagayan De Oro (1030500000) | Agusan (1030500001) | OSM object name: Agusan Barangay Hall | Nominatim: barangay 'Agusan', city Cagayan de Oro | Agusan (1030500001), City of Cagayan De Oro | yes | 116 |
| 12 | Mindanao | 6.9951, 122.1773 | Zamboanga del Sur | City of Zamboanga (0931700000) | Cabaluay (0931700015) | OSM object name: Cabaluay Barangay Hall | Nominatim: barangay 'Cabaluay', city Zamboanga City | Cabaluay (0931700015), City of Zamboanga | yes | 1414 |
| 13 | Mindanao | 6.0944, 125.1521 | South Cotabato | City of General Santos (1230800000) | Labangal (1230800012) | OSM object name: Labangal Barangay Hall | Nominatim: barangay 'Labangal', city General Santos | Labangal (1230800012), City of General Santos | yes | 374 |
| 14 | Ambiguous Tacloban case (the one benchmark miss) | 11.2048, 125.0263 | Leyte | City of Tacloban (0831600000) | Barangay 90 (0831600123) | OSM object name: Barangay 90 Hall | Nominatim: barangay 'Barangay 89', city Tacloban | Barangay 88 (0831600121), City of Tacloban | NO | 10 |
| 15 | Near a barangay boundary (~13 m from the edge) | 15.1419, 120.5819 | Pampanga | City of Angeles (0330100000) | Sta. Trinidad (0330100026) | OSM object name: Santa Trinidad Barangay Hall | Nominatim: barangay 'Santa Trinidad', city Angeles | Sta. Trinidad (0330100026), City of Angeles | yes | 13 |
| 16 | Baguio (added; city-level pin only) | 16.4138, 120.5914 | Benguet | City of Baguio (1430300000) | (city-level pin) | OSM object name: Baguio City Hall (city only) | Nominatim: quarter 'Rizal Monument', city Baguio | Rizal Monument Area (1430300155), City of Baguio | city yes | 60 |

Source A is the OpenStreetMap object the pin came from; source B is what Nominatim (the OSM geocoder) says about the same spot. Both derive from OpenStreetMap, so they are not fully independent. "~m to edge" is the approximate distance to the outer edge of the barangay polygon V2 found.

Data: philippines-json-maps v1.1.0, PSGC 3Q 2026, CC BY-IGO (NAMRIA/PSA via OCHA). Pins © OpenStreetMap contributors (ODbL).
