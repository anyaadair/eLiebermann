# The public site (eliebermann.org)

This project (eLiebermann) is the **workshop**: everything is worked on here, and
its test site is https://anyaadair.github.io/eLiebermann/.

The public site is a separate project, **anyaadair/eliebermann-site** (the
**shop window**). Nobody edits it by hand: the Publish button builds it from the
workshop and replaces everything in it.

## Updating the public site

1. Go to the **Actions** tab of this project.
2. Choose **Publish the public site** on the left.
3. Click **Run workflow**, then the green **Run workflow** button.
4. Wait for the green tick (a few minutes). The public site updates a minute or two later.

The summary of the run lists what was left out.

## What the public version leaves out or changes

- **rules.txt**: the list, in plain lines: editions and translations still in
  copyright, draft translations, whole clause files, working pages, and whether
  search engines may list the site. Change the list here, then press Publish.
- **prepare.py**: makes the changes. Besides the list, it always sets the
  site's address to eliebermann.org and takes out the "View the TEI file" and
  "Edit on GitHub" links and the notes that say which workshop file a list
  comes from. If a page is rewritten so that one of these changes no longer
  fits, Publish stops with an error naming the page, rather than publish
  something wrong.

The workshop's own files are never changed by Publish.
