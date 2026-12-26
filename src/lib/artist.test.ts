import { describe, expect, it } from 'vitest'
import artists from '../data/layers/artists.json'
import { artistKey, primaryArtist } from './artist.ts'

describe('primaryArtist', () => {
  it.each([
    ['Post Malone & The Weeknd', 'Post Malone'],
    ['Ellie Goulding, Diplo & Swae Lee', 'Ellie Goulding'],
    ['Beck & Phoenix', 'Beck'],
    ['Some Artist feat. Someone Else', 'Some Artist'],
    ['Some Artist Feat Someone Else', 'Some Artist'],
    ['  Padded Artist  ', 'Padded Artist'],
    ['Plain Artist', 'Plain Artist'],
  ])('splits %s into %s', (name, expected) => {
    expect(primaryArtist(name)).toBe(expected)
  })

  it.each([
    'Mumford & Sons',
    'Earth, Wind & Fire',
    'Black Country, New Road',
    'King Gizzard & The Lizard Wizard',
    'Zeal & Ardor',
    'Judah & The Lion',
    'Dream, Ivory',
    'Mo Lowda & the Humble',
    'St. Paul & The Broken Bones',
  ])('keeps the band name %s whole', (name) => {
    expect(primaryArtist(name)).toBe(name)
  })

  it('keeps a listed band whole when a guest follows it', () => {
    expect(primaryArtist('Drew Holcomb & The Neighbors & The National Parks')).toBe('Drew Holcomb & The Neighbors')
    expect(primaryArtist('Hillsong Young & Free & Aodhán King')).toBe('Hillsong Young & Free')
  })

  it('matches a listed band regardless of case', () => {
    expect(primaryArtist('MUMFORD & SONS')).toBe('MUMFORD & SONS')
  })

  it('does not treat a name that merely starts with a listed band as that band', () => {
    expect(primaryArtist('Earth, Wind & Fireworks')).toBe('Earth')
  })

  it('has every listed band come out whole', () => {
    for (const band of artists.keepWhole) expect(primaryArtist(band)).toBe(band)
  })
})

describe('artistKey', () => {
  it('groups the same primary artist whatever the guests or the case', () => {
    expect(artistKey('Post Malone & Swae Lee')).toBe(artistKey('post malone & The Weeknd'))
    expect(artistKey('Post Malone')).toBe('post malone')
  })

  it('keeps different bands apart', () => {
    expect(artistKey('Earth, Wind & Fire')).not.toBe(artistKey('Earth'))
  })
})
