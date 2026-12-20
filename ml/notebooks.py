"""Thực thi notebook bằng venv hiện tại."""
import sys
import nbformat
from nbclient import NotebookClient
from src.data import ML

for path in sorted((ML/"notebooks").glob("*.ipynb")):
    nb = nbformat.read(path,4)
    NotebookClient(nb,timeout=180,kernel_name="python3",resources={"metadata":{"path":str(path.parent)}}).execute()
    assert sys.version.split()[0] in nb.cells[1].outputs[0].text
    nbformat.validate(nb)
    nbformat.write(nb,path)
    print(path.name,flush=True)
