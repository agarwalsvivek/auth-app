package com.authapp.api;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

// Marks an endpoint that needs a logged-in user and, if a permission is given, one whose
// role has it. AuthInterceptor does the check, and passes the user on as the request
// attribute "user". Endpoints without this are public.
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@interface RequireAuth {

	String permission() default "";

}
