import { window } from '../utils/window';
import { RECORDER_GLOBAL_NAME } from '../config';
import { MixpanelRecorder } from './recorder';

window[RECORDER_GLOBAL_NAME] = MixpanelRecorder;
