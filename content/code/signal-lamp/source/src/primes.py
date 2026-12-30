# All the primes below n.
def primes(n):
    keep = [True] * n
    for i in range(2, int(n ** 0.5) + 1):
        if keep[i]:
            for j in range(i * i, n, i):
                keep[j] = False
    return [i for i in range(2, n) if keep[i]]
