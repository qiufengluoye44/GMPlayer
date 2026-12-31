// Separate chunk on purpose: apple-fonts.scss pulls in the SF Pro woff2 files
// (~1 MB total). Importing this module dynamically keeps both the CSS and the
// fonts out of the main entry bundle so they load after the first paint.
import "./apple-fonts.scss";
