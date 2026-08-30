import {act, fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {AppState, Pressable, Text} from 'react-native';

import {contentAPI} from '../src/api/content';
import {AppContentProvider, useAppContent} from '../src/context/AppContentContext';
import type {Bootstrap} from '../src/types/content';

jest.mock('../src/api/content', () => ({
  contentAPI: {bootstrap: jest.fn()},
}));

const bootstrapMock = contentAPI.bootstrap as jest.Mock;

const bootstrap = (flags: Record<string, boolean>): Bootstrap => ({
  featureFlags: flags,
  promotions: [],
});

const Probe = () => {
  const value = useAppContent();
  return (
    <>
      <Text testID="loading">{String(value.loading)}</Text>
      <Text testID="stale">{String(value.stale)}</Text>
      <Text testID="error">{value.error ?? ''}</Text>
      <Text testID="flags">{value.bootstrap ? JSON.stringify(value.bootstrap.featureFlags) : ''}</Text>
      <Pressable onPress={value.refresh} testID="refresh" />
    </>
  );
};

const renderProvider = () => render(
  <AppContentProvider>
    <Probe />
  </AppContentProvider>,
);

test('loads bootstrap content once on mount and exposes it through context', async () => {
  bootstrapMock.mockResolvedValue({data: bootstrap({show_reorder: true}), stale: false});

  await act(async () => {
    renderProvider();
  });

  expect(bootstrapMock).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('loading')).toHaveTextContent('false');
  expect(screen.getByTestId('flags')).toHaveTextContent('{"show_reorder":true}');
  expect(screen.getByTestId('stale')).toHaveTextContent('false');
});

test('a failed refresh keeps the last-known bootstrap and marks it stale instead of clearing it', async () => {
  bootstrapMock.mockResolvedValueOnce({data: bootstrap({show_reorder: false}), stale: false});
  await act(async () => {
    renderProvider();
  });
  expect(screen.getByTestId('flags')).toHaveTextContent('{"show_reorder":false}');

  bootstrapMock.mockRejectedValueOnce(new Error('Network unavailable.'));
  await act(async () => {
    fireEvent.press(screen.getByTestId('refresh'));
  });

  expect(screen.getByTestId('flags')).toHaveTextContent('{"show_reorder":false}');
  expect(screen.getByTestId('stale')).toHaveTextContent('true');
  expect(screen.getByTestId('error')).toHaveTextContent('Network unavailable.');
});

test('re-fetches when the app returns to the foreground after an initial load', async () => {
  const listeners: Array<(state: string) => void> = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    listeners.push(handler as (state: string) => void);
    return {remove: jest.fn()};
  });
  bootstrapMock.mockResolvedValue({data: bootstrap({}), stale: false});

  await act(async () => {
    renderProvider();
  });
  expect(bootstrapMock).toHaveBeenCalledTimes(1);

  await act(async () => {
    listeners.forEach(listener => listener('active'));
  });

  expect(bootstrapMock).toHaveBeenCalledTimes(2);
});

test('useAppContent throws when rendered outside AppContentProvider, guarding a wiring mistake', () => {
  const failure = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => {
    ReactTestRenderer.act(() => {
      ReactTestRenderer.create(<Probe />);
    });
  }).toThrow('useAppContent must be used inside AppContentProvider.');
  failure.mockRestore();
});
