# Global Light

The document has an optional angle (0–360°) and altitude (0–90°) with defaults 120° and 30°. A common shadow offset is (−cos(angle), sin(angle)) multiplied by distance, since Y increases downward. Local angles survive switching. A change invalidates document paint and is part of the same reversible edit as the stack. In 014 no active overlay requires lighting. The seven shading effects are reserved for 015.

## Phase 015

[Lighting](LIGHTING_SYSTEM.md) now drives both shadow directions and bevel shading.
