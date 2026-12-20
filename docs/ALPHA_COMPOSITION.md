# Straight input and premultiplied composition

Let a be the effective source alpha and d the backdrop alpha. Output alpha is a+(1−a)d. For source s, background b and blend B, accumulate a((1−d)s+dB(b,s))+(1−a)db. Divide by positive output alpha for straight ImageData and round to the nearest byte. Skip zero contributions. Ignore invisible backdrop RGB. Browser surfaces may quantize again.

Fill and opacity multiply content coverage. They are applied only once to a clipping chain. This is a common coverage model across modes. It does not emulate application-specific Fill curves.
