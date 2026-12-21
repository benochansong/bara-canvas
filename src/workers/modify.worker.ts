import { serve } from '../engines/color/tasks'
import { createModify } from '../engines/modify/job'
serve(createModify())
