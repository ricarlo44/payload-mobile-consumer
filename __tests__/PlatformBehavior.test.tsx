import {fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';
import {Linking, Platform} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {OperationalGate} from '../src/components/OperationalGate';
import {useAppContent} from '../src/context/AppContentContext';
import type {Bootstrap} from '../src/types/content';

jest.mock('../src/context/AppContentContext', () => ({useAppContent: jest.fn()}));

const useAppContentMock = useAppContent as jest.MockedFunction<typeof useAppContent>;

const metrics = {frame: {height: 844, width: 390, x: 0, y: 0}, insets: {bottom: 34, left: 0, right: 0, top: 47}};

const bootstrap: Bootstrap = {
  featureFlags: {},
  operationalControls: {
    appUpdate: {
      androidStoreUrl: 'https://play.google.com/store/apps/details?id=com.casamaiz',
      iosStoreUrl: 'https://apps.apple.com/app/casa-maiz/id0000000000',
      minimumVersion: '3.0.0',
      policy: 'required',
    },
    mode: 'normal',
  },
  promotions: [],
};

/**
 * One platform-aware boundary (Part 3.5), parametrized over both platforms
 * instead of duplicating the whole OperationalGate suite: the only thing
 * that differs by Platform.OS here is which app-store URL the update button
 * opens, so that's the only thing this test varies.
 */
describe.each([
  ['ios', 'https://apps.apple.com/app/casa-maiz/id0000000000'],
  ['android', 'https://play.google.com/store/apps/details?id=com.casamaiz'],
] as const)('OperationalGate required update on %s', (platform, expectedStoreUrl) => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', {configurable: true, get: () => platform});
    useAppContentMock.mockReturnValue({bootstrap, error: null, loading: false, refresh: jest.fn(), stale: false});
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {configurable: true, get: () => originalOS});
  });

  test(`opens the ${platform} store URL, not the other platform's`, async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <OperationalGate>{null}</OperationalGate>
      </SafeAreaProvider>,
    );

    await fireEvent.press(screen.getByTestId('update-now-button'));

    expect(openURL).toHaveBeenCalledWith(expectedStoreUrl);
  });
});
