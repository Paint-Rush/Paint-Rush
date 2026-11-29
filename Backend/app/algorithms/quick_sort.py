def quick_sort(arr, low, high):
    """Sort the inclusive range in place, without Python recursion."""
    pending = [(low, high)]
    while pending:
        first, last = pending.pop()
        if first >= last:
            continue
        middle = partition(arr, first, last)
        pending.append((first, middle))
        pending.append((middle + 1, last))


def partition(arr, low, high):
    pivot = arr[(low + high) // 2]
    left, right = low, high
    while True:
        while arr[left] < pivot:
            left += 1
        while arr[right] > pivot:
            right -= 1
        if left >= right:
            return right
        arr[left], arr[right] = arr[right], arr[left]
        left += 1
        right -= 1
