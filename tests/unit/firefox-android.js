import { expect } from 'chai';
import { _ } from '../../src/utils';

describe(`_.info.browser`, function() {
  it(`returns Firefox for Firefox on Android`, function() {
    const userAgent = 'Mozilla/5.0 (Android 13; Mobile; rv:115.0) Gecko/115.0 Firefox/115.0';
    const vendor = '';
    const opera = false;

    expect(_.info.browser(userAgent, vendor, opera)).to.equal('Firefox');
  });
});
