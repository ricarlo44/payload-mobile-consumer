import {render, screen} from '@testing-library/react-native';
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';

import {ContentAlerts} from '../src/components/ContentAlerts';
import {RemoteImage} from '../src/components/RemoteImage';
import type {ContentAlert} from '../src/types/content';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('react-native-device-info', () => ({getUniqueId: jest.fn()}));

/**
 * Two executable accessibility behaviors (per the assessment's Accessibility
 * Automation section), on the two components most likely to be encountered
 * by a screen-reader user: a CMS-triggered alert, and CMS-supplied media.
 *
 * What this proves, and what it does not:
 * - It proves the *props* React Native hands to the platform accessibility
 *   APIs are correct: accessible names, roles, and live-region behavior.
 *   RNTL renders to a JS host-node tree, not a real iOS/Android accessibility
 *   tree, so it cannot prove VoiceOver/TalkBack actually announces this
 *   correctly, that focus visibly moves, or that on-device timing/latency
 *   is acceptable. On-device verification (VoiceOver/TalkBack) is the
 *   documented remaining gap -- see "Which important risks remain untested"
 *   in this README.
 */

const alert = (overrides: Partial<ContentAlert> = {}): ContentAlert => ({
  actions: [{href: '/menu', label: 'See the menu'}],
  dismissible: true,
  frequency: {type: 'always'},
  id: 'alert',
  message: 'Alert message',
  pageSlugs: [],
  placement: 'modal',
  priority: 1,
  revision: 1,
  title: 'Alert title',
  trigger: {type: 'load'},
  ...overrides,
});

test('a content alert announces itself as an accessible, dismissible modal region', async () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ContentAlerts alerts={[alert()]} isFocused onNavigate={() => undefined} pageLoaded scrollPercent={0} slug="home" />,
    );
  });

  // Accessible name, role, and hint (Part: "Accessible names, roles,
  // states, and hints"): the modal's accessible name combines title and
  // message, it is marked as a modal for focus containment, and the
  // dismiss control has its own descriptive accessible name and role.
  const modal = renderer!.root.findByProps({testID: 'content-alert-modal'});
  expect(modal.props.accessibilityLabel).toBe('Alert title. Alert message');
  expect(modal.props.accessibilityViewIsModal).toBe(true);

  const dismiss = renderer!.root.findByProps({testID: 'dismiss-modal-alert'});
  expect(dismiss.props.accessibilityRole).toBe('button');
  expect(dismiss.props.accessibilityLabel).toBe('Dismiss Alert title');
});

test('a non-dismissible top-bar alert is announced as a live status update', async () => {
  let renderer: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ContentAlerts
        alerts={[alert({dismissible: false, placement: 'topBar'})]}
        isFocused
        onNavigate={() => undefined}
        pageLoaded
        scrollPercent={0}
        slug="home"
      />,
    );
  });

  // Error/status announcement (Part: "Error or status announcements"):
  // screen readers pick up accessibilityRole="alert" without requiring
  // focus to already be on the element.
  const title = renderer!.root.findByProps({accessibilityRole: 'alert'});
  expect(title.props.children).toBe('Alert title');
  expect(renderer!.root.findAllByProps({testID: 'dismiss-top-bar-alert'})).toHaveLength(0);
});

test('CMS media always resolves to either a described image or a silent placeholder, never an unlabeled one', async () => {
  await render(<RemoteImage media={{id: 'm', alt: 'Grilled corn on a blue plate', url: '/media/corn.webp'}} />);
  expect(screen.getByLabelText('Grilled corn on a blue plate')).toBeOnTheScreen();

  await render(<RemoteImage media={{id: 'm2', alt: undefined, url: undefined}} />);
  const placeholder = screen.getByTestId('image-placeholder');
  // Nothing to say about it yet (no failure, no alt) -- accessible must stay
  // false so a screen reader does not announce an empty, meaningless node.
  expect(placeholder.props.accessible).toBeFalsy();
});
