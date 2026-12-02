export function shouldShowWelcome({ native, completed, hasExistingData, hasGoogleProfile }) {
  return native === true &&
    completed !== true &&
    hasExistingData !== true &&
    hasGoogleProfile !== true;
}
