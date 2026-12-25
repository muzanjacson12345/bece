export function classifyMigrationCandidate({
  reportId,
  issueNumber = 0,
  issueUrl = '',
  requestedVisibility = '',
  publicReport = false
} = {}) {
  if (typeof reportId !== 'string' || !/^[A-Za-z0-9_-]{1,150}$/.test(reportId)) {
    return 'malformed';
  }

  // A new report explicitly saved as private cannot be made public just because
  // a stale or imported GitHub link happens to be present on its record.
  if (requestedVisibility === 'private' && publicReport !== true) {
    return 'privateSkipped';
  }

  if (Number.isSafeInteger(Number(issueNumber)) && Number(issueNumber) > 0
    && typeof issueUrl === 'string' && issueUrl.trim()) {
    return 'legacyLinkedToPreserve';
  }

  return publicReport === true ? 'wouldSync' : 'privateSkipped';
}
