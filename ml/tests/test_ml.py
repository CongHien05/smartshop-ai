import unittest
import numpy as np
import pandas as pd
from src.data import clean, matrix, split
from src.models import fit_base, fit_als, infer, scale, rank
from src.evaluation import quality, cohort
from src.export import pack, unpack


def fixture():
    records = []
    for i in range(20):
        for j in [i%5,(i+1)%5]:
            records.append([str(i),str(10000+j),f" Tea Pot {j+10}",1,
                            pd.Timestamp("2020-01-01")+pd.Timedelta(days=i),5,i%3])
    return pd.DataFrame(records,columns="InvoiceNo StockCode Description Quantity InvoiceDate UnitPrice CustomerID".split())


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.df = clean(fixture())[0]
        cls.b = fit_als(fit_base(cls.df[:12]),[3,3])

    def test_filter(self):
        bad = fixture()[:6].copy()
        for i,(col,value) in enumerate(zip(["InvoiceNo","CustomerID","Quantity","UnitPrice","Description","StockCode"],
                                           ["C0",np.nan,-1,0,None,"POST"])):
            bad.loc[i,col] = value
        self.assertEqual(len(clean(pd.concat([fixture(),fixture(),bad]))[0]),40)

    def test_determinism(self):
        pd.testing.assert_frame_equal(clean(fixture().sample(frac=1,random_state=42))[0],self.df)

    def test_split(self):
        parts = split(self.df)
        self.assertEqual([len(p) for p in parts],[28,6,6])
        self.assertLess(parts[0].InvoiceDate.max(),parts[-1].InvoiceDate.min())

    def test_invoice(self):
        d = fixture()
        d.loc[0,"InvoiceDate"] += pd.Timedelta(days=14)
        a,b,c = split(clean(d)[0])
        self.assertFalse(set(a.InvoiceNo)&set(b.InvoiceNo))
        self.assertEqual(len(b[b.InvoiceNo=="0"]),2)

    def test_mapping(self):
        u,i,x = matrix(self.df)
        self.assertEqual(x.shape,(3,5))
        self.assertEqual(i[0],"10000")
        self.assertTrue(np.array_equal(u,np.arange(3)))
        self.assertEqual(x.dtype,np.float32)

    def test_pop(self):
        np.testing.assert_array_equal(self.b["pop"],[3,3,2,2,2])
        np.testing.assert_array_equal(infer(self.b,None,0),[0,1,2,3])

    def test_tfidf(self):
        self.assertIn("tea pot",self.b["vectorizer"].vocabulary_)
        f = self.b["tf"]
        self.assertAlmostEqual(float((f[0] @ f[1].T)[0,0]),float(self.b["content"][0,1]),places=6)

    def test_als(self):
        self.assertEqual(self.b["model"].item_factors.shape,(5,3))
        self.assertTrue(np.isfinite(self.b["loss"]).all())
        self.assertTrue(len(infer(self.b,self.b["history"][0],2)))

    def test_scale(self):
        np.testing.assert_allclose(scale(np.array([1,2,3])),[0,.5,1])
        self.assertFalse(scale(np.ones(4)).any())
        with self.assertRaises(ValueError):
            scale(np.array([np.nan]))

    def test_top(self):
        self.assertEqual(len(rank(np.arange(6),np.ones(6))),4)
        p = self.b["history"][0]
        for i in range(4):
            self.assertFalse(set(infer(self.b,p,i,[.2,.4,.4]))&set(p[0]))

    def test_metrics(self):
        p,r,n = quality([1,4],{1,2})
        np.testing.assert_allclose([p,r,n],[.25,.5,1/(1+1/np.log2(3))])

    def test_cold(self):
        for i in range(4):
            np.testing.assert_array_equal(infer(self.b,None,i),infer(self.b,None,0))

    def test_serde(self):
        g = self.b["als"]
        self.assertEqual((unpack(pack(g))!=g).nnz,0)

    def test_cutoff(self):
        future = self.df[:2].copy()
        future.loc[0,"StockCode"]="99999"
        cases,counts = cohort(self.b,future)
        self.assertEqual(counts["new_items"],1)
        self.assertFalse(cases)
        self.assertNotIn("99999",self.b["items"])
