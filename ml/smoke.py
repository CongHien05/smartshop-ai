import sys
import implicit, joblib, matplotlib, nbformat, nbconvert, openpyxl, sklearn, seaborn, yaml
import numpy as np
from scipy.sparse import csr_matrix
from implicit.cpu.als import AlternatingLeastSquares
from nbclient import NotebookClient

assert sys.version_info[:3] == (3,12,9)
x = csr_matrix([[4,0,0],[4,3,0],[0,3,4]], dtype="f")
a = AlternatingLeastSquares(factors=2, iterations=3, num_threads=1, random_state=42)
a.fit(x, show_progress=False)
ids, scores = a.recommend(0,x[:1],N=1)
assert ids[0] != 0 and np.isfinite(scores).all()
nb = nbformat.v4.new_notebook(cells=[nbformat.v4.new_code_cell("import sys; print(sys.executable)")])
NotebookClient(nb,kernel_name="python3").execute()
assert nb.cells[0].outputs[0].text.strip().lower() == sys.executable.lower()
print(sys.executable, implicit.__version__, ids, scores)
