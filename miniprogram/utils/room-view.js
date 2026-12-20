function nextImageState(item, kind) {
  if (kind === 'cover') {
    if (item.coverSource === 'cover' && item.avatarUrl) {
      return Object.assign({}, item, { coverSrc: item.avatarUrl, coverSource: 'avatar' })
    }
    return Object.assign({}, item, { coverSrc: '', coverSource: 'placeholder' })
  }
  if (kind === 'avatar') {
    return Object.assign({}, item, { avatarSrc: '', avatarSource: 'placeholder' })
  }
  return item
}

module.exports = { nextImageState }
