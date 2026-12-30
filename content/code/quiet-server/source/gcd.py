# The largest number that goes into both.
def gcd(a, b):
    while b:
        a, b = b, a % b
    return a
