import { expect } from 'chai';
import jsdomSetup from './jsdom-setup';

describe('install snippet', function() {
  jsdomSetup({
    html: '<script></script>',
    reImportModules: ['../../src/loaders/mixpanel-jslib-snippet'],
  });

  it('queues recording controls in call order until the library loads', function() {
    const mixpanel = window.mixpanel;
    mixpanel.init('token');
    mixpanel.start_session_recording();
    mixpanel.pause_session_recording();
    mixpanel.resume_session_recording();
    mixpanel.stop_session_recording();

    expect(mixpanel.slice()).to.deep.equal([
      ['start_session_recording'],
      ['pause_session_recording'],
      ['resume_session_recording'],
      ['stop_session_recording'],
    ]);
  });
});
