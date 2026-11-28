import unittest
from app.performance_limits import TokenBudget

class PerformanceBudgetTest(unittest.TestCase):
    def test_burst_refill_and_isolation(self):
        b=TokenBudget()
        self.assertTrue(b.take((1,'search'),2,60,now=0))
        self.assertTrue(b.take((1,'search'),2,60,now=0))
        self.assertFalse(b.take((1,'search'),2,60,now=0))
        self.assertTrue(b.take((2,'search'),2,60,now=0))
        self.assertTrue(b.take((1,'search'),2,60,now=1))
        self.assertFalse(b.take((1,'search'),2,60,now=1))
    def test_bounded_storage(self):
        b=TokenBudget(capacity=2)
        for key in range(3): b.take(key,1,1,now=0)
        self.assertEqual(len(b.items),2)
