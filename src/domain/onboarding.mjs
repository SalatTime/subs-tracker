export function shouldShowWelcome({ native, completed, hasGoogleProfile }) {
  return native === true && completed !== true && hasGoogleProfile !== true;
}
