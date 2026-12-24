import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOKING_THEME_PRESETS, parseBookingTheme, bookingThemeContrastIssue, bookingThemeCssVariables, themeAccentColors} from '../lib/booking-theme/input.ts';

test('every offered palette validates and provides readable page and card text', () => {
  for (const {name, theme} of BOOKING_THEME_PRESETS) {
    assert.deepEqual(parseBookingTheme(theme), theme, name);
    assert.equal(bookingThemeContrastIssue(theme), null, name);
    const variables = bookingThemeCssVariables(theme);
    assert.equal(variables['--booking-card-bg'], theme.schedulerBackground);
    assert.equal(variables['--booking-button-ink'], themeAccentColors(theme).buttonText);
  }
});

test('Midnight uses dark labels on its bright accent and low contrast remains a warning', () => {
  const theme = BOOKING_THEME_PRESETS.find(({name}) => name === 'Midnight').theme;
  assert.equal(themeAccentColors(theme).buttonText, '#000000');
  const lowContrast = {...theme, schedulerText: theme.schedulerBackground};
  assert.ok(bookingThemeContrastIssue(lowContrast));
  assert.deepEqual(parseBookingTheme(lowContrast), lowContrast);
});
