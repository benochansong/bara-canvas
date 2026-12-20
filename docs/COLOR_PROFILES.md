# Color handling

Rendering uses the browser's default sRGB canvas with 8-bit RGBA. JPEG, WebP and PNG decoding uses the browser's default color conversion. ICC markers and AVIF colr are reported when detected. Marker detection does not establish the original gamut or transformation accuracy. No unverified source profile is assigned to newly encoded pixels. A browser encoder can emit its own sRGB marker.

TIFF and PSD samples are interpreted as RGB. CMYK JPEG and high-depth image conversion may differ from the original. No CMYK or HDR editing, soft proofing or independent ICC transform is implemented. Asset intent only describes downstream use. Future color management should compare known ICC test vectors against a managed reference.
