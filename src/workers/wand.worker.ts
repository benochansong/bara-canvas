import { serve } from '../engines/color/tasks'
import { createEngine } from '../engines/wand/engine'
serve(createEngine())
