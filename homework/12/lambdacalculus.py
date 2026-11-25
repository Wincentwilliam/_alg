# Lambda calculus in Python: Church numerals, booleans, and the Y (Z) combinator.
# Only single-argument functions are used (currying), as in pure lambda calculus.

# --- Church numerals: the number n means "apply f n times" ---
ZERO = lambda f: lambda x: x
SUCC = lambda n: lambda f: lambda x: f(n(f)(x))
ADD  = lambda m: lambda n: lambda f: lambda x: m(f)(n(f)(x))
MUL  = lambda m: lambda n: lambda f: m(n(f))
PRED = lambda n: lambda f: lambda x: n(lambda g: lambda h: h(g(f)))(lambda _: x)(lambda u: u)

def to_int(n):  return n(lambda k: k + 1)(0)
def from_int(k):
    n = ZERO
    for _ in range(k):
        n = SUCC(n)
    return n

# --- Church booleans ---
TRUE  = lambda a: lambda b: a
FALSE = lambda a: lambda b: b
IS_ZERO = lambda n: n(lambda _: FALSE)(TRUE)

# --- Closure demo: the inner function remembers x ---
make_adder = lambda x: lambda y: x + y
add5 = make_adder(5)

# --- Z combinator (Y for strict languages): recursion without naming the function ---
Z = lambda f: (lambda x: f(lambda v: x(x)(v)))(lambda x: f(lambda v: x(x)(v)))

# Factorial written WITHOUT the function referring to itself by name:
fact = Z(lambda self: lambda n:
         1 if IS_ZERO(from_int(n))(True)(False) else n * self(n - 1))

if __name__ == "__main__":
    print("closure add5(3)         =", add5(3))
    print("2 + 3                   =", to_int(ADD(from_int(2))(from_int(3))))
    print("4 * 5                   =", to_int(MUL(from_int(4))(from_int(5))))
    print("pred(7)                 =", to_int(PRED(from_int(7))))
    print("is_zero(0), is_zero(3)  =", IS_ZERO(ZERO)(True)(False), IS_ZERO(from_int(3))(True)(False))
    print("factorial(5) via Z      =", fact(5))