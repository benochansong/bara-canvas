# Stroke engine

engines/styles/masks.ts computes squared Euclidean distances by two 1D passes over the lower envelope of parabolas. Fractional boundary pixels have signed value 0.5−alpha. Opaque pixel centers inside a hard edge start at −0.5, outside at +0.5. Convert document size to field pixels with zoom and style scale. The field covers islands and holes.

For width r, the signed stroke field is abs(d−offset)−r/2, where offsets are +r/2, 0 and −r/2 for outside, centered and inside respectively. Smooth over one sample or threshold for a hard edge. Solid, gradient and wrapped pattern sources use the existing fill samplers. Each stroke has its own ID. The inside pass is masked by the original silhouette.
