# Batch Resize

File → Batch Resize accepts local PNG, JPEG and WebP. Each file is inspected before decoding. Set a maximum rectangle or a percentage. Fit inside preserves proportions. Fill crops the center. Padding, stretch and canvas-only options are also available. Choose a filter, PNG transparency or JPEG quality with a white matte. Set a filename prefix, suffix and optional sequence.

One job decodes and resamples at a time. The UI shows original and target sizes, row progress, status and errors. A bad file leaves other jobs runnable. Stop cancels the active worker and prevents subsequent jobs starting. Finished blobs remain available until removed or the dialog closes. Retry failed files independently. Download one file or a stored ZIP with collision-safe names. Combined archive payloads above 256 MiB require individual downloads. Browser download destinations remain under user control. No source file handles are written.
