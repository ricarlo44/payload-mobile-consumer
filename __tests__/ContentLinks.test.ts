import {Linking} from 'react-native';

import {hrefForCMSLink, openContentLink} from '../src/components/blocks/contentLinks';
import type {CMSLink} from '../src/types/content';

describe('openContentLink: CMS destination resolver', () => {
  test('routes an internal path through onNavigate instead of Linking', async () => {
    const openURL = jest.spyOn(Linking, 'openURL');
    const onNavigate = jest.fn();

    await openContentLink('/menu', onNavigate);

    expect(onNavigate).toHaveBeenCalledWith('/menu');
    expect(openURL).not.toHaveBeenCalled();
  });

  test('opens a supported external scheme through Linking', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onNavigate = jest.fn();

    await openContentLink('tel:+15555555555', onNavigate);

    expect(openURL).toHaveBeenCalledWith('tel:+15555555555');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  test('does not navigate or crash when the device cannot open the URL', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
    const openURL = jest.spyOn(Linking, 'openURL');
    const onNavigate = jest.fn();
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await openContentLink('mailto:hola@example.com', onNavigate);

    expect(openURL).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
    warning.mockRestore();
  });

  test('does not navigate or crash for an unrecognized URL scheme', async () => {
    const onNavigate = jest.fn();
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await openContentLink('ftp://legacy.example.com', onNavigate);

    expect(onNavigate).not.toHaveBeenCalled();
    warning.mockRestore();
  });

  test('does not navigate or crash when the CMS sends an empty destination', async () => {
    const onNavigate = jest.fn();
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    await openContentLink(undefined, onNavigate);
    await openContentLink('   ', onNavigate);

    expect(onNavigate).not.toHaveBeenCalled();
    warning.mockRestore();
  });
});

describe('hrefForCMSLink: CMS reference resolver', () => {
  const referenceLink = (overrides: Partial<CMSLink> = {}): CMSLink => ({
    label: 'Learn more',
    type: 'reference',
    reference: {relationTo: 'pages', value: {slug: 'menu'}},
    ...overrides,
  });

  test('resolves a page reference to its site-relative path', () => {
    expect(hrefForCMSLink(referenceLink())).toBe('/menu');
  });

  test('resolves the home page reference to the root path, not "/home"', () => {
    expect(hrefForCMSLink(referenceLink({reference: {relationTo: 'pages', value: {slug: 'home'}}}))).toBe('/');
  });

  test('resolves a post reference under its own path segment', () => {
    expect(
      hrefForCMSLink(referenceLink({reference: {relationTo: 'posts', value: {slug: 'announcement'}}})),
    ).toBe('/posts/announcement');
  });

  test('falls back to the custom URL when the link is not a reference', () => {
    expect(hrefForCMSLink({label: 'External', type: 'custom', url: 'https://example.com'})).toBe(
      'https://example.com',
    );
  });

  test('returns undefined for a reference whose target has not been populated with a slug', () => {
    expect(hrefForCMSLink(referenceLink({reference: {relationTo: 'pages', value: 'unpopulated-id'}}))).toBe(
      undefined,
    );
  });

  test('returns undefined when no link is provided', () => {
    expect(hrefForCMSLink(undefined)).toBe(undefined);
  });
});
