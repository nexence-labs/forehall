<?php

namespace Forehall\Laravel;

use InvalidArgumentException;

/** A transform with a missing part or a value that isn't a finite number. */
class InvalidTransform extends InvalidArgumentException {}
