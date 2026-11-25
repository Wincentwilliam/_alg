# A tiny DFA engine shared by the examples.
def run_dfa(transitions, start, accepting, text):
    """transitions: {(state, symbol): next_state}. Missing entry = reject."""
    state = start
    for ch in text:
        state = transitions.get((state, ch))
        if state is None:
            return False
    return state in accepting