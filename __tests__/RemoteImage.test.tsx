import {fireEvent, render, screen} from '@testing-library/react-native';
import React from 'react';

import {RemoteImage} from '../src/components/RemoteImage';
import type {Media} from '../src/types/content';

const media = (overrides: Partial<Media> = {}): Media => ({id: 'media', ...overrides});

test('resolves a relative Payload media path against the configured CMS origin', async () => {
  await render(<RemoteImage media={media({url: '/media/hero.webp', alt: 'A plate of tacos'})} />);
  expect(screen.getByLabelText('A plate of tacos').props.source.uri).toBe(
    'https://payload-cms-poc-seven.vercel.app/media/hero.webp',
  );
});

test('leaves an already-absolute media URL unchanged', async () => {
  await render(<RemoteImage media={media({url: 'https://cdn.example.com/hero.webp', alt: 'A plate of tacos'})} />);
  expect(screen.getByLabelText('A plate of tacos').props.source.uri).toBe('https://cdn.example.com/hero.webp');
});

test('shows an unlabeled placeholder instead of a broken image when the CMS sends no media', async () => {
  await render(<RemoteImage media={undefined} />);
  expect(screen.getByTestId('image-placeholder')).toBeOnTheScreen();
  // Nothing to describe to assistive technology: the placeholder must not be
  // announced as an image, since it never depicted the intended content.
  expect(screen.getByTestId('image-placeholder').props.accessible).toBeFalsy();
});

test('falls back to an accessible placeholder, describing the failure, when the image fails to load', async () => {
  await render(<RemoteImage media={media({url: '/media/hero.webp', alt: 'A plate of tacos'})} />);
  const image = screen.getByLabelText('A plate of tacos');

  await fireEvent(image, 'onError');

  const placeholder = screen.getByTestId('image-placeholder');
  expect(placeholder.props.accessible).toBe(true);
  expect(placeholder.props.accessibilityLabel).toBe('A plate of tacos. Image unavailable.');
});

test('renders decoratively -- inaccessible -- when the CMS provides no alt text', async () => {
  await render(<RemoteImage media={media({url: '/media/hero.webp', alt: undefined})} />);

  // No alt text means no accessible name is available to query by, which is
  // itself part of what this test proves: the image is not exposed to
  // assistive technology at all rather than being announced with no label.
  expect(screen.queryByTestId('image-placeholder')).not.toBeOnTheScreen();
  const tree = screen.toJSON() as {props: Record<string, unknown>} | null;
  expect(tree?.props.accessible).toBeFalsy();
  expect(tree?.props.accessibilityLabel).toBeUndefined();
});
