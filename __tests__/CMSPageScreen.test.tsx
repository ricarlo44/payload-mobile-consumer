import {fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';
import {Linking} from 'react-native';

import {CMSPageScreen} from '../src/screens/CMSPageScreen';
import {useAppContent} from '../src/context/AppContentContext';
import {useCMSPage} from '../src/context/useCMSPage';
import type {Bootstrap, CMSPage, ContentBlock} from '../src/types/content';

jest.mock('../src/context/AppContentContext', () => ({useAppContent: jest.fn()}));
jest.mock('../src/context/useCMSPage', () => ({useCMSPage: jest.fn()}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({navigate: mockNavigate, getParent: () => undefined}),
}));

const useAppContentMock = useAppContent as jest.MockedFunction<typeof useAppContent>;
const useCMSPageMock = useCMSPage as jest.MockedFunction<typeof useCMSPage>;

const emptyBootstrap: Bootstrap = {featureFlags: {}, promotions: []};

const page = (layout: ContentBlock[]): CMSPage => ({
  id: 'home',
  layout,
  slug: 'home',
  title: 'Home',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const withPage = (data: ReturnType<typeof useCMSPageMock>) => {
  useAppContentMock.mockReturnValue({bootstrap: emptyBootstrap, error: null, loading: false, refresh: jest.fn(), stale: false});
  useCMSPageMock.mockReturnValue(data);
};

test('renders each delivered block without assuming a fixed payload order', async () => {
  withPage({
    page: page([
      {blockType: 'textBlock', heading: 'Second', body: ''},
      {blockType: 'textBlock', heading: 'First', body: ''},
    ]),
    error: null,
    loading: false,
    refreshing: false,
    reload: jest.fn(),
    stale: false,
  });

  await render(<CMSPageScreen slug="home" />);

  // Content is driven by whatever the CMS returns, in the order it returns
  // it -- not a fixed array position the test happens to expect.
  expect(screen.getByText('Second')).toBeOnTheScreen();
  expect(screen.getByText('First')).toBeOnTheScreen();
});

test('renders the rest of the page when the layout mixes unknown, incomplete, and empty blocks', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  withPage({
    page: page([
      {blockType: 'restaurantHero', headline: 'Welcome'}, // no image, no actions
      {blockType: 'cardGrid', title: 'Dishes', cards: []}, // empty array
      {blockType: 'futureBlock', someNewField: true} as unknown as ContentBlock, // unknown to this build
      {blockType: 'textBlock', heading: 'Still here', body: ''},
    ]),
    error: null,
    loading: false,
    refreshing: false,
    reload: jest.fn(),
    stale: false,
  });

  await render(<CMSPageScreen slug="home" />);

  expect(screen.getByText('Welcome')).toBeOnTheScreen();
  expect(screen.getByText('Dishes')).toBeOnTheScreen();
  expect(screen.getByText('Still here')).toBeOnTheScreen();
  warning.mockRestore();
});

test('a CMS-provided internal destination navigates through the stack navigator', async () => {
  withPage({
    page: page([
      {
        blockType: 'restaurantCTA',
        headline: 'Ready to eat?',
        label: 'See the menu',
        destination: {path: '/menu'},
      },
    ]),
    error: null,
    loading: false,
    refreshing: false,
    reload: jest.fn(),
    stale: false,
  });

  await render(<CMSPageScreen slug="home" />);
  await fireEvent.press(screen.getByText('See the menu'));

  expect(mockNavigate).toHaveBeenCalledWith('Menu');
});

test('a CMS path with no matching in-app route opens the public website instead of failing silently', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  withPage({
    page: page([
      {
        blockType: 'restaurantCTA',
        headline: 'Something new',
        label: 'See it',
        destination: {path: '/catering'},
      },
    ]),
    error: null,
    loading: false,
    refreshing: false,
    reload: jest.fn(),
    stale: false,
  });

  await render(<CMSPageScreen slug="home" />);
  await fireEvent.press(screen.getByText('See it'));

  expect(openURL).toHaveBeenCalledWith('https://payload-website-consumer.vercel.app/catering');
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('shows an offline banner for stale cached content without blocking the page', async () => {
  withPage({
    page: page([{blockType: 'textBlock', heading: 'Cached', body: ''}]),
    error: null,
    loading: false,
    refreshing: false,
    reload: jest.fn(),
    stale: true,
  });

  await render(<CMSPageScreen slug="home" />);

  expect(screen.getByTestId('offline-content-banner')).toBeOnTheScreen();
  expect(screen.getByText('Cached')).toBeOnTheScreen();
});
