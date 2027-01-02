"""Access-filtered home queries, shared by bootstrap and refresh endpoints."""


def folders(t, u):
    return t.all(
        """SELECT f.id,f.name,f.owner,p.name AS creator,p.role AS owner_role,
  CASE WHEN f.owner=? OR ?='admin' OR (?='manager' AND p.role='admin') THEN 'owner' ELSE fm.permission END AS permission,
  (SELECT count(*) FROM document_folder x WHERE x.folder=f.id) AS total
  FROM folders f JOIN people p ON p.id=f.owner
  LEFT JOIN folder_members fm ON fm.folder=f.id AND fm.uid=?
  WHERE f.owner=? OR ?='admin' OR (?='manager' AND p.role='admin') OR fm.uid IS NOT NULL ORDER BY f.created DESC""",
        (u["id"], u["role"], u["role"], u["id"], u["id"], u["role"], u["role"]),
    )


def listing(t, u):
    return t.all(
        """WITH visible AS (
SELECT d.id,d.title,d.filename,d.owner,d.modified,d.closed,d.rev,p.name AS author,e.name AS editor,
 f.id AS folder,f.name AS folder_name,
 CASE WHEN ?='admin' OR (?='manager' AND fp.role='admin') OR f.owner=? THEN 'owner'
 WHEN f.id IS NOT NULL THEN CASE WHEN fm.permission='edit' AND d.owner=? THEN 'owner' ELSE fm.permission END
 WHEN d.owner=? THEN 'owner' ELSE g.permission END AS permission
FROM documents d JOIN people p ON d.owner=p.id JOIN people e ON d.editor=e.id
LEFT JOIN document_folder df ON d.id=df.doc LEFT JOIN folders f ON df.folder=f.id
LEFT JOIN people fp ON fp.id=f.owner
LEFT JOIN folder_members fm ON fm.folder=f.id AND fm.uid=?
LEFT JOIN grants_doc g ON g.doc=d.id AND g.uid=?)
SELECT v.*, (SELECT COUNT(*) FROM scan_events sc WHERE sc.doc=v.id) AS scans,
(SELECT p.name FROM scan_events sc JOIN people p ON p.id=sc.actor WHERE sc.doc=v.id ORDER BY sc.created DESC LIMIT 1) AS uploader
FROM visible v WHERE permission IS NOT NULL ORDER BY modified DESC""",
        (u["role"], u["role"]) + (u["id"],) * 5,
    )


def snapshot(t, user):
    return {"folders": folders(t, user), "docs": listing(t, user)}
