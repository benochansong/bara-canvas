# Image metadata

Document Information shows source format, encoded size, recorded resolution, profile marker, camera, date and available author, rights and EXIF fields alongside current document properties. GPS presence is recorded as a flag. Coordinate values and opaque EXIF payloads are discarded. Supported source summaries may be stored in the native project. Inspect a project before sharing it.

JPEG decoding delegates EXIF orientation to the browser once. Raw TIFF pixels use an explicit orientation transform. Fresh output starts with normalized pixels. Density and profile markers are separate from identifying metadata. PNG pHYs and BMP store pixels per metre, JPEG JFIF uses integer PPI, TIFF uses rational tags and PSD uses fixed point. Fractional discrepancies are expected.

By default no personal fields are copied. Remove optional metadata has the same effect on the current whitelist. Author and copyright, copyright alone or custom strings can be written as UTF-8 XMP in PNG and JPEG. Reading back custom Korean author data, all eight EXIF transforms and removal of a GPS-tagged JPEG are covered by the tests. Other formats receive no source metadata blocks. No complete IPTC, EXIF, ICC or XMP round-trip is promised.
